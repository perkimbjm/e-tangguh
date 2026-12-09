import { Global, Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env';
import { BlindIndex } from './blind-index';
import { FieldCipher } from './field-cipher';

@Global()
@Module({
  providers: [
    {
      provide: FieldCipher,
      inject: [ENV],
      useFactory: (env: Env) =>
        FieldCipher.fromConfig(env.FIELD_ENC_KEY_VERSION, env.FIELD_ENC_KEY, env.FIELD_ENC_OLD_KEYS),
    },
    {
      provide: BlindIndex,
      inject: [ENV],
      useFactory: (env: Env) => new BlindIndex(Buffer.from(env.BLIND_INDEX_KEY, 'base64')),
    },
  ],
  exports: [FieldCipher, BlindIndex],
})
export class CryptoModule {}
