# Simulador CAPPO 200

Gêmeo digital **didático** do multicalibrador portátil **CAPPO 200 (Ecil)**: ligue o aparelho, use a tela touch
como no equipamento, ligue cabos, mangueiras e plugues entre o CAPPO e sensores, transmissores e acessórios de
pressão, e veja as leituras reagirem. Ligações erradas abrem um alerta explicando **qual borne usar**.

> Simulador didático baseado no manual do CAPPO 200; não substitui o manual nem a calibração real.

- Sem backend: tudo roda no navegador e funciona offline.
- Dois artefatos: site estático/PWA (`dist/`) e **arquivo HTML único** (`dist-single/simulador-cappo-200.html`),
  que abre com duplo clique em computador sem permissão de instalação e pode ficar em qualquer nuvem (pCloud etc.).
- Interface em português do Brasil; telas do CAPPO em PT/EN (Config › Language).

## Como rodar

Requer Node.js 18+.

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # testes do engine (Vitest)
npm run test:e2e     # gera o HTML único e roda os testes Playwright (desktop + celular 390×780)
npm run lint
```

## Gerar o HTML único

```bash
npm run build:single
# → dist-single/simulador-cappo-200.html  (~300 kB, tudo embutido: JS, CSS, ícone; sem CDN)
```

Abra o arquivo com duplo clique, ou envie para o pCloud / Google Drive / OneDrive / SharePoint e compartilhe o
link. Ele não registra service worker (não é necessário: o arquivo já é autocontido).

## Publicar no GitHub Pages (PWA instalável)

```bash
npm run build        # → dist/ (index.html, assets, manifest, sw.js, ícones)
```

Opção simples: publique a pasta `dist/` na branch `gh-pages` (por exemplo com `npx gh-pages -d dist`) e ative
Pages em *Settings › Pages*. Como o `base` do Vite é `./`, funciona em qualquer subcaminho
(`https://usuario.github.io/repo/`). No Netlify, arraste a pasta `dist/` ou use *build command* `npm run build` e
*publish directory* `dist`. No celular, use "Adicionar à tela inicial" para instalar.

## Gerar o APK para Android (Capacitor)

O projeto `android/` (Capacitor) empacota a pasta `dist/` dentro do app: ele funciona 100% offline,
sem hospedagem. O service worker fica desligado dentro do app.

Requisitos: JDK 21 e Android SDK (platform 36 + build-tools), por exemplo via Android Studio.
Indique o SDK com `ANDROID_HOME` ou com `android/local.properties` (`sdk.dir=/caminho/do/sdk`).

```bash
npm run android:apk        # build + cap sync + gradlew assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
```

- Depois de mudar o código: `npm run android:sync` (ou `npm run android:apk` de novo).
- Abrir no Android Studio: `npx cap open android`.
- Versão para distribuir/Play Store: Android Studio › *Build › Generate Signed App Bundle / APK*
  (crie e guarde a keystore; todas as atualizações precisam da mesma chave). Aumente `versionCode`
  e `versionName` em `android/app/build.gradle` a cada versão.
- Ícones e splash foram gerados a partir de `public/icon-512.png`
  (`android/app/src/main/res/mipmap-*` e `drawable*/splash.png`).

## Estrutura

```
src/
  engine/            lógica pura, sem React (100% testável)
    types.ts         Terminal, Device, Wire, Bench, CappoState, Diagnostic …
    thermocouple.ts  NIST ITS-90 (J K T E N R S B): FEM direta, inversa oficial + Newton
    rtd.ts           Callendar–Van Dusen (IEC/JIS/SAMA), Cu10, Ni120, tolerância ASTM E1137
    units.ts         °C/°F e 14 unidades de pressão
    format.ts        resolução, ruído no último dígito, nunca "−0.000"
    catalog.ts       equipamentos da bancada: bornes tipados, geometria, ligações internas
    network.ts       redes elétricas/pneumáticas por union-find, plugues
    circuit.ts       solucionador: tensão, resistência (direcional), malhas 4–20 mA, frequência
    cappo.ts         modelo do CAPPO: faixas, menus, textos PT/EN, Escala X, saída efetiva
    evaluate.ts      leitura de tudo (CH1, CH2, transmissores, válvula, indicador, módulos CP)
    tick.ts          tempo: forno (τ≈4 s), bomba/vazamento, pressostato, rampa, leak test, bateria…
    diagnose.ts      diagnose(): regras de ligação → {nível, título, explicação, comoCorrigir, bornes}
    scenarios.ts     12 cenários guiados
    *.test.ts        Vitest
  store/             Zustand (estado da app), persistência em localStorage, bipes WebAudio
  ui/
    Bench.tsx        bancada infinita (pan, zoom, pinça), cabos em Bézier com "barriga"
    devices/         corpos dos equipamentos
    cappo/           corpo do CAPPO e todas as telas (Home, menus, teclados, Config, gráfico, ajuda)
    Assistant.tsx    assistente de ligação em tempo real
    AlertModal.tsx   modal de ligação errada (Desfazer / Mostrar bornes corretos / Entendi)
tests/e2e/           Playwright
public/              manifest, service worker e ícones (só no build do site)
scripts/icons.mjs    regera os PNGs do ícone a partir de public/icon.svg
```

## Decisões e simplificações do modelo

- **Ligação elétrica**: cada equipamento expõe elementos de dois terminais (FEM, resistor, fonte, transmissor
  regulador de corrente, carga). Tensão é lida em alta impedância; corrente de malha é achada por ciclos simples
  que passam pelo elemento. É suficiente para ligações de bancada; não é um SPICE.
- **Junta fria**: os bornes do CAPPO estão na temperatura ambiente (ajustável no forno). Rj INTERNA = ambiente.
- **Switch Teste**: o contato é lido entre os bornes **2 e 3 da SAÍDA**.
- **Smart Probe**: o equipamento tem coeficientes "verdadeiros"; o CAPPO converte com os coeficientes de
  Config › Probe 1–3 (altere-os para ver o efeito).
- **Cu10/Ni120, JIS, SAMA**: coeficientes documentados em `src/engine/rtd.ts`.
- **Persistência**: só preferências (layout da bancada e configurações do CAPPO), em `localStorage` com try/catch.
- Senha de demonstração da Proteção: **1234** (alterável em Config › Proteção › Alterar senha).

Os valores do `Manual_CAPPO_200.pdf` prevalecem em caso de divergência; ajuste-os em `engine/cappo.ts`,
`engine/catalog.ts` e `engine/diagnose.ts`.
