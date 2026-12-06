import { Redirect } from 'expo-router'

/** handshake://home, used by the widget. */
export default function Home() {
  return <Redirect href="/" />
}
