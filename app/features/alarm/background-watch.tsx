import AsyncStorage from '@react-native-async-storage/async-storage'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Buffer } from 'buffer'
import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { useEffect, useRef, useState } from 'react'
import { Platform, Pressable } from 'react-native'
import { Button } from '@/components/ds/button'
import { Card, Problem } from '@/components/ds/card'
import { T } from '@/components/ds/text'
import type { TradeTerms } from '@/features/escrow/use-trades'
import { useBaseline } from '@/features/watchdog/use-watchdog'
import { apiPost, UnreachableError } from '@/utils/api'
import { useAppActive } from '@/utils/use-app-active'
import { verifySignedMessage } from '@/utils/verify-signed-message'
import { setupAlarmChannel } from './notifications'
import { useAlarmPermission } from './permission'

type Role = 'buyer' | 'seller'
type Proof = { token: string; signature: string }

const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId
const configured = Platform.OS === 'android' && typeof projectId === 'string' && projectId.length > 0
const tokenKey = ['watch-push-token', projectId]
const proofKey = (trade: string, role: Role) => `handshake:watch:${trade}:${role}`

const watchMessage = (trade: string, role: Role, token: string): Uint8Array =>
  Buffer.from(JSON.stringify(['handshake:watch:v1', trade, role, token]), 'utf8')

export function BackgroundWatch(props: {
  trade: string
  role: Role | null | undefined
  terms: TradeTerms | undefined
  watching: boolean
  closed: boolean
}) {
  if (!configured) return null
  return <WatchRegistration {...props} />
}

function WatchRegistration({ trade, role, terms, watching, closed }: Parameters<typeof BackgroundWatch>[0]) {
  const { account, signMessages } = useMobileWallet()
  const client = useQueryClient()
  const active = useAppActive()
  const permission = useAlarmPermission()
  const [testing, setTesting] = useState(false)
  const attempted = useRef('')
  const removed = useRef(false)
  const enabled = watching && active && !!role && !!account && !!permission.data?.granted
  const baseline = useBaseline(trade, terms, enabled)
  const token = useQuery({
    queryKey: tokenKey,
    queryFn: async () => {
      await setupAlarmChannel()
      return (await Notifications.getExpoPushTokenAsync({ projectId })).data
    },
    enabled,
    staleTime: Infinity,
    retry: false,
  })
  useEffect(() => {
    if (!enabled) return
    const subscription = Notifications.addPushTokenListener((devicePushToken) => {
      void Notifications.getExpoPushTokenAsync({ projectId, devicePushToken })
        .then((result) => client.setQueryData(tokenKey, result.data))
        .catch(() => {
          void client.invalidateQueries({ queryKey: tokenKey })
        })
    })
    return () => subscription.remove()
  }, [client, enabled])

  useEffect(() => {
    if (!closed || removed.current) return
    removed.current = true
    void apiPost('/api/watch/unregister', { trade })
      .then(() => AsyncStorage.multiRemove([proofKey(trade, 'buyer'), proofKey(trade, 'seller')]))
      .catch(() => {
        /* The scheduler also removes closed trades after reading devnet. */
      })
  }, [closed, trade])

  const rate = terms ? `${terms.ngnPerToken}:${terms.agreedAt ?? 0}` : ''
  const { data: pushToken, refetch } = token
  const { mutate, error, isPending, isSuccess, variables } = useMutation({
    // The first request right after the wallet hands control back can fail while the app is still
    // coming to the foreground. The signed proof is saved before the request, so a retry never
    // asks the wallet again.
    retry: (count, failure) => count < 2 && failure instanceof UnreachableError,
    retryDelay: 2000,
    mutationFn: async (replay: boolean) => {
      const record = baseline.data
      if (!account || !role || !terms || !pushToken || !record || !enabled)
        throw new Error('Open the trade and allow notifications first')
      const key = proofKey(trade, role)
      const raw = await AsyncStorage.getItem(key)
      let proof = raw ? (JSON.parse(raw) as Proof) : null
      if (!proof || proof.token !== pushToken) {
        const message = watchMessage(trade, role, pushToken)
        const [signed] = await signMessages([message])
        if (!signed) throw new Error('The wallet returned no signature')
        const signature = verifySignedMessage({ message, publicKey: account.address.toBytes(), signed })
        proof = { token: pushToken, signature }
        await AsyncStorage.setItem(key, JSON.stringify(proof))
      }
      await apiPost('/api/watch/register', {
        trade,
        role,
        pushToken,
        baseline: record.baseline,
        agreedNgnPerToken: terms.ngnPerToken,
        agreedAt: terms.agreedAt ?? 0,
        signature: proof.signature,
        ...(replay && { replay: 'latest' }),
      })
    },
  })
  const ready = enabled && !!pushToken && !!baseline.data && !!terms
  const key = `${role}:${pushToken}:${rate}`
  useEffect(() => {
    if (!ready || attempted.current === key) return
    attempted.current = key
    mutate(false)
  }, [ready, key, mutate])

  if (!watching || !role || !permission.data?.granted) return null
  return (
    <Card>
      <Pressable delayLongPress={900} onLongPress={() => setTesting((open) => !open)}>
        <T accessibilityRole="header" v="headline">
          Background alarms
        </T>
      </Pressable>
      {error || token.error || baseline.error ? (
        <Problem
          error={error ?? token.error ?? baseline.error}
          message="Couldn’t set up alerts. Retry, or keep the trade open for checks."
          onRetry={() => {
            if (token.error) void refetch()
            else if (baseline.error) void baseline.refetch()
            else mutate(variables ?? false)
          }}
        />
      ) : isSuccess ? (
        <T color="ink-muted" v="body-sm">
          {variables
            ? 'Test queued. You can lock your phone now.'
            : 'This phone can receive alerts while the trade is open.'}
        </T>
      ) : (
        <T color="ink-muted" v="body-sm">
          Confirm in your wallet once to get alerts for this trade.
        </T>
      )}
      {testing ? (
        <Button
          disabled={!ready || isPending}
          onPress={() => mutate(true)}
          size="md"
          title="Send a test alarm in 10 seconds"
          variant="secondary"
        />
      ) : null}
    </Card>
  )
}
