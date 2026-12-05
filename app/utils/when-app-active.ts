import { AppState } from 'react-native'

/**
 * A wallet call can resolve while this app is still behind the wallet, and Android refuses a background app
 * the network. Await this after the wallet and before the next request.
 */
export function whenAppActive(timeoutMs = 10_000): Promise<void> {
  if (AppState.currentState === 'active') return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      subscription.remove()
      resolve()
    }
    const timer = setTimeout(done, timeoutMs)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') done()
    })
  })
}
