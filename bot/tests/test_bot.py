import os
import sys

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
