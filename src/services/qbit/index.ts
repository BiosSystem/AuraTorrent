import IProvider from './IProvider'
import MockProvider from './MockProvider'
import { createMultiClientProvider } from './MultiClientAdapter'
import QBitProvider from './QbitProvider'

const qbit: IProvider =
  import.meta.env.MODE === 'demo' || (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_PROVIDER === 'true')
    ? MockProvider.getInstance()
    : createMultiClientProvider(QBitProvider.getInstance())

export default qbit
