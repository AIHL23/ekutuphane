const textEncoder = new TextEncoder();

const toBase64Url = (buffer: ArrayBuffer | Uint8Array): string => {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  bytes.forEach(byte => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};

const fromBase64Url = (value: string): ArrayBuffer => {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer.slice(0);
};

const getRpId = () => window.location.hostname || 'localhost';

const normalizeMode = (mode: 'fingerprint' | 'face'): 'platform' => 'platform';

export const isWebAuthnSupported = (): boolean =>
  typeof window !== 'undefined' &&
  'PublicKeyCredential' in window &&
  typeof navigator !== 'undefined' &&
  !!navigator.credentials;

export const registerBiometricCredential = async (
  user: {
    id: string;
    name: string;
    displayName: string;
  },
  mode: 'fingerprint' | 'face'
) => {
  if (!isWebAuthnSupported()) {
    throw new Error('Bu cihazda biyometrik doğrulama desteklenmiyor.');
  }

  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = textEncoder.encode(user.id);

  const credential = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: 'E-Kütüphane',
        id: getRpId()
      },
      user: {
        id: userId,
        name: user.name,
        displayName: user.displayName
      },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'required',
        requireResidentKey: true,
        userVerification: 'required'
      },
      timeout: 60000,
      attestation: 'none'
    }
  }) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Biyometrik kayıt oluşturulamadı.');
  }

  const response = credential.response as AuthenticatorAttestationResponse;
  const transports =
    typeof response.getTransports === 'function'
      ? response.getTransports()
      : [];

  return {
    credentialId: toBase64Url(credential.rawId),
    publicKey: toBase64Url(response.getPublicKey?.() || new Uint8Array()),
    counter: 0,
    transports,
    deviceType: normalizeMode(mode)
  };
};

export const verifyBiometricCredential = async (credentialId?: string) => {
  if (!isWebAuthnSupported()) {
    throw new Error('Bu cihazda biyometrik doğrulama desteklenmiyor.');
  }

  const challenge = crypto.getRandomValues(new Uint8Array(32));

  const allowCredentials = credentialId
    ? [
        {
          id: fromBase64Url(credentialId),
          type: 'public-key' as PublicKeyCredentialType,
          transports: ['internal' as AuthenticatorTransport]
        }
      ]
    : undefined;

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials,
      userVerification: 'required',
      rpId: getRpId(),
      timeout: 60000
    }
  }) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error('Biyometrik doğrulama başarısız oldu.');
  }

  const response = assertion.response as AuthenticatorAssertionResponse;

  return {
    credentialId: toBase64Url(assertion.rawId),
    counter: 0,
    authenticatorData: toBase64Url(response.authenticatorData),
    signature: toBase64Url(response.signature),
    clientDataJSON: toBase64Url(response.clientDataJSON)
  };
};
