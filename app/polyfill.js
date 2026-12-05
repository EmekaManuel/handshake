import { install } from 'react-native-quick-crypto'
import { Buffer } from 'buffer'

install()

global.Buffer = global.Buffer ?? Buffer

// On Hermes, Buffer.subarray can return a plain Uint8Array, which breaks Anchor's account decoding
// ("readUIntLE is not a function"). Keep the Buffer prototype on the result.
for (const BufferClass of [Buffer, global.Buffer]) {
  BufferClass.prototype.subarray = function subarray(begin, end) {
    const result = Uint8Array.prototype.subarray.call(this, begin, end)
    Object.setPrototypeOf(result, BufferClass.prototype)
    return result
  }
}
