import asyncio
import os
import subprocess
import sys
from types import SimpleNamespace

import pytest
from aiohttp import web

# Import the bot module from the parent directory
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import main as bot  # noqa: E402


def test_is_allowed_accepts_listed_user():
    bot.ALLOWED_USERS = [111, 222]
    assert bot.is_allowed(111) is True
    assert bot.is_allowed(222) is True


def test_is_allowed_rejects_unlisted_user():
    bot.ALLOWED_USERS = [111, 222]
    assert bot.is_allowed(999) is False


def test_is_allowed_denies_when_list_empty():
    bot.ALLOWED_USERS = []
    assert bot.is_allowed(111) is False


def test_owner_set_only_by_owner_id_is_allowed(tmp_path):
    env = {**os.environ, "OWNER_ID": "42", "ALLOWED_USERS": "", "ALLOWED_USERS_FILE": str(tmp_path / "users.txt")}
    code = "import main as bot; assert bot.is_allowed(42) and not bot.is_allowed(43)"
    subprocess.run([sys.executable, "-c", code], cwd=os.path.dirname(bot.__file__), env=env, check=True)


def test_owner_id_prefers_explicit_env():
    bot.OWNER_ID = 555
    bot.ALLOWED_USERS = [111, 222]
    assert bot.owner_id() == 555


def test_owner_id_falls_back_to_first_allowed():
    bot.OWNER_ID = None
    bot.ALLOWED_USERS = [111, 222]
    assert bot.owner_id() == 111


def test_owner_id_none_when_no_users():
    bot.OWNER_ID = None
    bot.ALLOWED_USERS = []
    assert bot.owner_id() is None


def test_finished_message_escapes_html_metacharacters():
    msg = bot._fmt_finished("Ubuntu <22.04> & More_[x]")
    # Raw angle brackets and ampersands must be escaped so Telegram HTML parsing
    # cannot be broken (or hijacked) by a crafted torrent name.
    assert "<22.04>" not in msg
    assert "&lt;22.04&gt;" in msg
    assert "&amp;" in msg


def test_error_message_escapes_name_and_state():
    msg = bot._fmt_error("bad<name>", "error")
    assert "bad&lt;name&gt;" in msg
    assert "error" in msg


def test_rate_limit_allows_up_to_max_commands():
    bot.RATE_LIMIT_MAX = 3
    bot.RATE_LIMIT_WINDOW = 10
    bot._command_times.clear()
    for _ in range(3):
        assert bot.is_rate_limited(42) is False


def test_rate_limit_blocks_after_max_commands():
    bot.RATE_LIMIT_MAX = 3
    bot.RATE_LIMIT_WINDOW = 10
    bot._command_times.clear()
    for _ in range(3):
        bot.is_rate_limited(42)
    assert bot.is_rate_limited(42) is True


def test_rate_limit_is_isolated_per_user():
    bot.RATE_LIMIT_MAX = 1
    bot.RATE_LIMIT_WINDOW = 10
    bot._command_times.clear()
    assert bot.is_rate_limited(1) is False
    assert bot.is_rate_limited(2) is False
    assert bot.is_rate_limited(1) is True


def test_rate_limit_window_expires_old_entries():
    bot.RATE_LIMIT_MAX = 1
    bot.RATE_LIMIT_WINDOW = 10
    bot._command_times.clear()
    assert bot.is_rate_limited(7) is False
    # Simulate the window having elapsed by backdating the recorded timestamp.
    bot._command_times[7][0] -= bot.RATE_LIMIT_WINDOW + 1
    assert bot.is_rate_limited(7) is False


def test_transition_detects_all_completed_states():
    assert bot.handle_transition(bot.TorrentState.DOWNLOADING, bot.TorrentState.STALLED_UP, "Ubuntu") is not None
    assert bot.handle_transition(bot.TorrentState.FORCED_DL, bot.TorrentState.STOPPED_UP, "Debian") is not None
    assert bot.handle_transition(bot.TorrentState.DOWNLOADING, bot.TorrentState.UPLOADING, "Arch") is not None
    assert bot.handle_transition(bot.TorrentState.UPLOADING, bot.TorrentState.STALLED_UP, "Arch") is None


def test_transition_detects_error_states():
    msg = bot.handle_transition(bot.TorrentState.DOWNLOADING, bot.TorrentState.MISSING_FILES, "Broken")
    assert msg is not None
    assert "missingFiles" in msg


def test_login_accepts_204_no_content_and_api_key():
    import asyncio

    class _FakeResp:
        def __init__(self, status):
            self.status = status

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

    class _FakeSession:
        closed = False

        def post(self, *args, **kwargs):
            return _FakeResp(204)

    async def _run():
        client = bot.QBittorrentClient()
        bot.QBITTORRENT_API_KEY = ""
        client._session = _FakeSession()
        assert await client.login() is True

        bot.QBITTORRENT_API_KEY = "qbt_test_key"
        assert await client.login() is True
        bot.QBITTORRENT_API_KEY = ""

    asyncio.run(_run())


def test_is_safe_torrent_url_blocks_file_and_javascript():
    assert bot.is_safe_torrent_url("magnet:?xt=urn:btih:abc") is True
    assert bot.is_safe_torrent_url("https://example.com/file.torrent") is True
    assert bot.is_safe_torrent_url("file:///etc/passwd") is False
    assert bot.is_safe_torrent_url("javascript:alert(1)") is False


def test_is_safe_torrent_url_takes_one_link_only():
    assert bot.is_safe_torrent_url("magnet:?xt=urn:btih:abc\nfile:///tmp/a.torrent") is False
    assert bot.is_safe_torrent_url("https://example.com/a.torrent https://example.com/b.torrent") is False


class _Message:
    def __init__(self, user_id, text):
        self.from_user = SimpleNamespace(id=user_id, username=None)
        self.text = text
        self.replies = []

    async def reply(self, text, **kwargs):
        self.replies.append(text)


class _Qbit:
    def __init__(self, hashes):
        self.hashes = hashes
        self.calls = []

    async def get_torrents(self):
        return [{"hash": h} for h in self.hashes]

    async def pause_torrents(self, hashes):
        self.calls.append(("pause", hashes))
        return True

    async def resume_torrents(self, hashes):
        self.calls.append(("resume", hashes))
        return True

    async def delete_torrents(self, hashes, delete_files=False):
        self.calls.append(("delete", hashes))
        return True


@pytest.fixture
def owner(monkeypatch):
    monkeypatch.setattr(bot, "OWNER_ID", None)
    monkeypatch.setattr(bot, "ALLOWED_USERS", [111])
    monkeypatch.setattr(bot, "RATE_LIMIT_MAX", 50)
    bot._command_times.clear()


def _send(handler, text, user_id=111):
    message = _Message(user_id, text)
    asyncio.run(handler(message))
    return message.replies


def test_short_hash_is_resolved_to_the_full_one(owner, monkeypatch):
    first, second = "aaaaaaaa" + "1" * 32, "aaaabbbb" + "2" * 32
    fake = _Qbit([first, second])
    monkeypatch.setattr(bot, "qbit", fake)

    _send(bot.cmd_delete, "/delete aaaaaaaa")
    _send(bot.cmd_pause, "/pause AAAABBBB")
    _send(bot.cmd_resume, "/resume all")
    assert fake.calls == [("delete", first), ("pause", second), ("resume", "all")]

    fake.calls.clear()
    assert "More than one" in _send(bot.cmd_delete, "/delete aaaa")[0]
    assert "No torrent" in _send(bot.cmd_pause, "/pause cccc")[0]
    assert "No torrent" in _send(bot.cmd_delete, "/delete all")[0]
    assert fake.calls == []


def test_add_user_is_closed_without_an_owner(owner, monkeypatch):
    monkeypatch.setattr(bot, "ALLOWED_USERS", [])
    assert "Only the primary owner" in _send(bot.cmd_add_user, "/add_user 999", user_id=999)[0]
    assert bot.ALLOWED_USERS == []
    with pytest.raises(SystemExit, match="OWNER_ID"):
        asyncio.run(bot.main())


def test_add_user_says_when_the_list_was_not_saved(owner, monkeypatch, tmp_path):
    monkeypatch.setattr(bot, "ALLOWED_USERS_FILE", str(tmp_path / "users.txt"))
    assert "(persisted)" in _send(bot.cmd_add_user, "/add_user 222")[0]
    assert (tmp_path / "users.txt").read_text() == "222\n"

    monkeypatch.setattr(bot, "ALLOWED_USERS_FILE", str(tmp_path / "missing" / "users.txt"))
    assert "could not be saved" in _send(bot.cmd_add_user, "/add_user 333")[0]


def test_login_session_is_kept_for_an_ip_address(monkeypatch):
    async def login(request):
        response = web.Response(text="Ok.")
        response.set_cookie("SID", "test")
        return response

    async def info(request):
        return web.json_response([]) if request.cookies.get("SID") == "test" else web.Response(status=403)

    async def run():
        app = web.Application()
        app.add_routes([web.post("/api/v2/auth/login", login), web.get("/api/v2/torrents/info", info)])
        runner = web.AppRunner(app)
        await runner.setup()
        site = web.TCPSite(runner, "127.0.0.1", 0)
        await site.start()
        monkeypatch.setattr(bot, "QBITTORRENT_URL", "http://127.0.0.1:%d" % runner.addresses[0][1])
        monkeypatch.setattr(bot, "QBITTORRENT_API_KEY", "")
        client = bot.QBittorrentClient()
        try:
            assert await client.login() is True
            session = await client._ensure_session()
            async with session.get(f"{bot.QBITTORRENT_URL}/api/v2/torrents/info") as response:
                assert response.status == 200
        finally:
            await client.close()
            await runner.cleanup()

    asyncio.run(run())
