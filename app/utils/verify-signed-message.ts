import bs58 from 'bs58'
import nacl from 'tweetnacl'

/**
 * Mobile Wallet Adapter returns the signed payload: the message with the 64-byte
 * ed25519 signature appended. Some wallets return the bare signature, so we take
 * the last 64 bytes either way and verify them against the original message.
 * Returns the signature in base58, or throws if it does not verify.
 */
export function verifySignedMessage({
  message,
  publicKey,
  signed,
}: {
  message: Uint8Array
  publicKey: Uint8Array
  signed: Uint8Array
}): string {
  const signature = signed.slice(-nacl.sign.signatureLength)
  if (signature.length !== nacl.sign.signatureLength || !nacl.sign.detached.verify(message, signature, publicKey)) {
    throw new Error('The wallet returned a signature that does not verify')
  }
  return bs58.encode(signature)
}
