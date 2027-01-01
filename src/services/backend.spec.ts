import { AxiosError, type AxiosAdapter } from 'axios'
import { expect, it } from 'vitest'
import { backend } from './backend'

it('tells a missing key apart from a failed read', async () => {
  const { axios } = backend as unknown as { axios: { defaults: { adapter: AxiosAdapter } } }
  let status = 200
  axios.defaults.adapter = config => {
    const response = { status, statusText: '', data: 'pong', headers: {}, config }
    return status === 200 ? Promise.resolve(response) : Promise.reject(new AxiosError('failed', undefined, config, undefined, response))
  }
  await backend.ping()

  status = 404
  await expect(backend.get('key')).resolves.toBeNull()
  status = 500
  await expect(backend.get('key')).rejects.toThrow('failed')
})
