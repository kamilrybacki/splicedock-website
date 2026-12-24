// A security key made of software, so that the lab can also record what happens after a strong approval.
//
// It signs the way a hardware key does. The gateway in the lab accepts it only because record.mjs lists the
// root certificate of its made-up maker under server.consent.hardware_roots. Certificates and keys are new
// on every run and stay in memory, apart from the root certificate in the temporary config.

import 'reflect-metadata';
import { createHash, generateKeyPairSync, randomBytes, sign, webcrypto } from 'node:crypto';
import { isoCBOR } from '@simplewebauthn/server/helpers';
import * as x509 from '@peculiar/x509';

x509.cryptoProvider.set(webcrypto);
const EC = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
const DAY = 86_400_000;
const sha256 = (data) => createHash('sha256').update(data).digest();
const url64 = (data) => Buffer.from(data).toString('base64url');

/** The same key pair for Node, which signs, and for Web Crypto, which the certificate library needs. */
async function keyPair() {
  const node = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const load = (key, use) => webcrypto.subtle.importKey('jwk', key.export({ format: 'jwk' }), EC, true, [use]);
  return { node, web: { publicKey: await load(node.publicKey, 'verify'), privateKey: await load(node.privateKey, 'sign') } };
}

/** The maker's root certificate, and the certificate that every key of its one model carries. */
async function makeMaker() {
  const [root, model] = [await keyPair(), await keyPair()];
  const common = { notBefore: new Date(Date.now() - DAY), notAfter: new Date(Date.now() + DAY), signingAlgorithm: EC };
  const rootCertificate = await x509.X509CertificateGenerator.createSelfSigned({
    ...common,
    serialNumber: '01',
    name: 'C=PL, O=Splicedock website lab, CN=Made-up security key maker',
    keys: root.web,
    extensions: [new x509.BasicConstraintsExtension(true, undefined, true), new x509.KeyUsagesExtension(x509.KeyUsageFlags.keyCertSign, true)],
  });
  const modelCertificate = await x509.X509CertificateGenerator.create({
    ...common,
    serialNumber: '02',
    issuer: rootCertificate.subject,
    // The WebAuthn standard asks for exactly this organisational unit.
    subject: 'C=PL, O=Splicedock website lab, OU=Authenticator Attestation, CN=Made-up security key',
    publicKey: model.web.publicKey,
    signingKey: root.web.privateKey,
    extensions: [new x509.BasicConstraintsExtension(false, undefined, true)],
  });
  return { rootPem: rootCertificate.toString('pem'), modelCertificate: new Uint8Array(modelCertificate.rawData), modelKey: model.node.privateKey };
}

export async function makeSecurityKey({ rpId, origin }) {
  const maker = await makeMaker();
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const id = randomBytes(16);
  let counter = 0;

  const clientData = (type, challenge) => Buffer.from(JSON.stringify({ type, challenge, origin }));
  /** Flags: 1 means touched, 4 that the PIN was entered, 64 that a public key follows. */
  const authenticatorData = (flags, rest = Buffer.alloc(0)) => {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(++counter);
    return Buffer.concat([sha256(rpId), Buffer.from([flags]), count, rest]);
  };
  const credential = { id: url64(id), rawId: url64(id), type: 'public-key', authenticatorAttachment: 'cross-platform', clientExtensionResults: {} };

  return {
    /** For server.consent.hardware_roots. */
    rootPem: maker.rootPem,

    /** Answers a registration challenge. */
    register({ challenge }) {
      const { x, y } = publicKey.export({ format: 'jwk' });
      const point = (value) => new Uint8Array(Buffer.from(value, 'base64url'));
      const cose = isoCBOR.encode(new Map([[1, 2], [3, -7], [-1, 1], [-2, point(x)], [-3, point(y)]]));
      const auth = authenticatorData(1 | 4 | 64, Buffer.concat([Buffer.alloc(16), Buffer.from([0, id.length]), id, cose]));
      const client = clientData('webauthn.create', challenge);
      const signature = sign('sha256', Buffer.concat([auth, sha256(client)]), maker.modelKey);
      const statement = new Map([['alg', -7], ['sig', new Uint8Array(signature)], ['x5c', [maker.modelCertificate]]]);
      const attestation = isoCBOR.encode(new Map([['fmt', 'packed'], ['attStmt', statement], ['authData', new Uint8Array(auth)]]));
      return { ...credential, response: { attestationObject: url64(attestation), clientDataJSON: url64(client), transports: ['usb'] } };
    },

    /** Answers an approval challenge, as if someone had entered the PIN and touched the key. */
    touch({ challenge }) {
      const auth = authenticatorData(1 | 4);
      const client = clientData('webauthn.get', challenge);
      const signature = sign('sha256', Buffer.concat([auth, sha256(client)]), privateKey);
      return { ...credential, response: { authenticatorData: url64(auth), clientDataJSON: url64(client), signature: url64(signature) } };
    },
  };
}
