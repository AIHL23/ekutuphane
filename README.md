<div align="center">
  <img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# EMAİHL Kütüphane Otomasyonu

Bu proje artık şu mimariyle çalışır:

- `Vite + React` frontend
- `Vercel Serverless Functions` API katmanı
- `Turso` veritabanı
- `Gemini AI` çağrıları yalnızca server-side

## Mimari

### Frontend
Tarayıcı tarafı sadece şu endpoint'lere istek atar:

- `POST /api/turso` → veri işlemleri
- `POST /api/ai` → Gemini AI işlemleri

### Backend
`api/` klasöründeki Vercel function dosyaları:

- `api/turso.ts`
- `api/ai.ts`

### Veritabanı
Tüm koleksiyon benzeri veriler Turso içinde `app_documents` tablosunda JSON document olarak tutulur.

---

## Gerekli ortam değişkenleri

`.env.local` dosyası oluşturun:

```env
TURSO_DATABASE_URL=libsql://YOUR_DATABASE_NAME-YOUR_ORG.turso.io
TURSO_AUTH_TOKEN=your_turso_auth_token_here
GEMINI_API_KEY=your_gemini_api_key_here
VAPID_PUBLIC_KEY=your_vapid_public_key_here
VAPID_PRIVATE_KEY=your_vapid_private_key_here
VAPID_SUBJECT=mailto:you@example.com
VITE_API_BASE_URL=
```

> Notlar:
> - `GEMINI_API_KEY` artık client-side değil, server-side kullanılır.
> - `VITE_API_BASE_URL` boş bırakılırsa web uygulaması aynı origin üzerindeki `/api/*` endpointlerini kullanır.
> - `VITE_API_BASE_URL`, özellikle `capacitor://`, `file://`, ayrı domain, ayrı port veya native wrapper senaryolarında API’nin tam adresini vermek için kullanılmalıdır.
> - Örnek: `VITE_API_BASE_URL=https://seninsite.vercel.app`

---

## Turso'ya bağlama adımları

## 1) Turso hesabı ve veritabanı oluştur
Turso CLI kurulu değilse:

```bash
npm install -g turso
```

Giriş yap:

```bash
turso auth login
```

Yeni veritabanı oluştur:

```bash
turso db create emaihl-kutuphane
```

Database URL al:

```bash
turso db show emaihl-kutuphane
```

Token oluştur:

```bash
turso db tokens create emaihl-kutuphane
```

Bu iki değeri alıp `.env.local` içine yaz:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`

---

## 2) Local geliştirme

Bu projede frontend ve Vercel API birlikte çalışır.

### Terminal 1 — Vercel API
```bash
npx vercel dev --listen 3001
```

Bu komut:
- `api/turso.ts`
- `api/ai.ts`

dosyalarını localde çalıştırır.

### Terminal 2 — Vite frontend
```bash
npm run dev
```

Frontend `http://localhost:3000` üzerinde açılır ve `/api/*` isteklerini `http://localhost:3001` üstündeki Vercel local server’a proxy eder.

Native wrapper, Capacitor WebView veya farklı origin kullanıyorsan `.env.local` içine ayrıca şunu ekle:

```env
VITE_API_BASE_URL=http://localhost:3001
```

Production’da ise örnek kullanım:

```env
VITE_API_BASE_URL=https://seninsite.vercel.app
```

---

## 3) Production için Vercel'e bağlama

Vercel CLI ile giriş yap:

```bash
npx vercel login
```

Projeyi bağla:

```bash
npx vercel
```

Sonra Vercel panelinde şu environment variable'ları ekle:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `GEMINI_API_KEY`
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`

İstersen CLI ile de ekleyebilirsin:

```bash
npx vercel env add TURSO_DATABASE_URL
npx vercel env add TURSO_AUTH_TOKEN
npx vercel env add GEMINI_API_KEY
```

Production deploy:

```bash
npx vercel --prod
```

---

## Vercel üzerinde AI ve API nasıl çalışır?

### `/api/turso`
Bu endpoint:
- Turso'ya bağlanır
- `app_documents` tablosunu otomatik oluşturur
- CRUD işlemlerini JSON document mantığıyla yapar

### `/api/ai`
Bu endpoint:
- Gemini API key'i sadece server-side okur
- kitap kapağı analizi yapar
- moderasyon yapar
- AI asistan cevapları üretir

Böylece API key artık tarayıcıya sızmaz.

---

## Kurulum özeti

```bash
npm install
npx vercel dev --listen 3001
npm run dev
```

Sonra:
- frontend: `http://localhost:3000`
- API: `http://localhost:3001/api/...`

---

## Güvenlik notu

Eğer daha önce gerçek `TURSO_AUTH_TOKEN` veya gerçek Gemini anahtarı repoya yazıldıysa:
1. eski token'ları iptal et
2. yeni token üret
3. yeni değerleri sadece `.env.local` ve Vercel Environment Variables içinde tut

---

## Mevcut önemli dosyalar

- `api/turso.ts` → Turso serverless API
- `api/ai.ts` → Gemini serverless API
- `services/storageService.ts` → frontend veri erişim katmanı
- `services/geminiService.ts` → frontend AI erişim katmanı
- `vite.config.ts` → local `/api` proxy ayarı
- `public/manifest.webmanifest` → PWA manifest
- `public/push-sw.js` → offline + push service worker

---

## PWA / APK (TWA) desteği

Bu proje artık PWA olarak kurulabilecek temel dosyalara sahiptir:

- `manifest.webmanifest`
- `service worker`
- mobil uygulama meta etiketleri
- offline cache başlangıç yapısı
- web push altyapısı

### Telefona uygulama gibi kurulum
Site HTTPS üzerinde yayınlandıktan sonra:
- Android Chrome üzerinden aç
- menüden **Ana ekrana ekle**
- uygulama standalone gibi açılır

### Android APK yapmak için önerilen yol
Basit WebView yerine **TWA (Trusted Web Activity)** kullan.

#### 1) Bubblewrap kur
```bash
npm install -g @bubblewrap/cli
```

#### 2) Site production’da yayında olsun
Örnek:
```txt
https://seninsite.vercel.app
```

#### 3) TWA başlat
```bash
bubblewrap init --manifest=https://seninsite.vercel.app/manifest.webmanifest
```

#### 4) APK/AAB üret
```bash
bubblewrap build
```

> Not: TWA için Android SDK / Java kurulumu gerekir. Bubblewrap eksik bağımlılıkları zaten söyler.

## Tarayıcı desteği ve gerçek teknik limitler

### Push bildirimleri
- Push altyapısı `service worker + Web Push + VAPID` ile çalışır.
- HTTPS zorunludur (`localhost` hariç).
- Kullanıcı bildirim iznini vermelidir.
- Site açık değilken de bildirim düşebilir; ancak bu, tarayıcının/işletim sisteminin push desteğine ve uygulamanın tamamen öldürülmemiş olmasına bağlıdır.
- Android Chrome tabanlı tarayıcılarda en stabil senaryo **PWA olarak kurulmuş uygulama** veya **TWA**’dır.
- iPhone/iPad tarafında web push desteği sadece uygun Safari/PWA koşullarında çalışır; “her tarayıcıda aynı şekilde” garanti edilemez.
- Bazı gömülü WebView’larda veya klasik wrapper’larda web push hiç çalışmayabilir.

### Kamera ve mikrofon
- `getUserMedia` ile çalışır.
- HTTPS zorunludur (`localhost` hariç).
- Kullanıcı izni gerekir.
- Arka planda sessizce açılamaz; tarayıcı güvenlik politikaları nedeniyle kullanıcı etkileşimi ve görünür sayfa gerekir.

### Parmak izi / yüz tanıma / biyometrik giriş
- Bu projede biyometrik giriş **ham parmak izi verisi** okumaz.
- Akış `services/webauthnService.ts` içindeki **WebAuthn / passkey / platform authenticator** mantığına dayanır.
- Yani cihaz destekliyorsa Face ID, Touch ID, Android biyometrik, Windows Hello gibi sistem doğrulayıcıları tetiklenir.
- Tarayıcı/işletim sistemi desteklemiyorsa özellik çalışmaz.
- En stabil deneyim için HTTPS + aynı domain + platform authenticator destekleyen modern tarayıcı gerekir.
- Basit WebView paketlemede WebAuthn desteği çoğu zaman eksik veya sorunludur.

### “Her tarayıcıda çalışsın” beklentisi için net durum
- **Web standardı ile** push, kamera, mikrofon ve biyometrik özelliklerin tümünü tüm tarayıcılarda birebir aynı davranışla garanti etmek mümkün değildir.
- Bu projede ulaşılabilecek en stabil kombinasyon:
  - web için: **HTTPS yayın + PWA**
  - Android uygulama hissi için: **TWA**
  - biyometrik için: **WebAuthn destekli modern tarayıcı**
- Eğer amaç Android uygulamasında daha agresif/native bildirim ve biyometrik davranışsa, yalnız web katmanı yerine **Capacitor native plugin** veya tam native katman gerekir.

### Önemli teknik not
- En stabil APK benzeri deneyim için **PWA + TWA** önerilir.
- Basit WebView paketlemede push, WebAuthn/parmak izi ve service worker daha sorunlu olur.
- Parmak izi bu projede şu an **WebAuthn/passkey** mantığıyla çalışır; native Android `BiometricPrompt` doğrudan bu web akışının parçası değildir.
- Ayrı origin, TWA dışı wrapper veya Capacitor kullanımında istemcinin API’ye erişebilmesi için `VITE_API_BASE_URL` tanımlanmalıdır.
