# nuhmercado-fe

Aplicativo mobile nativo do **NuhMercado** em **React Native (Expo + TypeScript)**.

## Estrutura Principal

- `src/api/` — Cliente HTTP tipado (`httpClient` com JSON, `FormData` e renovação automática de JWT via refresh token), armazenamento seguro (`secureStorage` / `tokenStore`) e funções de API (`authApi`, `userApi`, `storeApi`, `storeReviewApi`, `catalogApi`, `shoppingListApi`, `receiptApi`, `historyApi`, `pricingApi`, `flyerApi`, `insightsApi`, `healthApi`).
- `src/auth/` — `AuthContext` gerenciando sessão persistida com `expo-secure-store` e logout automático em caso de sessão inválida.
- `src/components/` — Componentes reutilizáveis (`BrandMark`, `AddListItemModal`, `ReceiptReviewView`, `FlyerReviewView`, `StoreBasketDetailModal`, `StoreReviewsModal`, `SplitPlanDetailModal`, `ProductOffersModal`, `BarcodeScannerModal`, `QuickVariantRegisterModal`).
- `src/config/env.ts` — Variáveis de ambiente (`EXPO_PUBLIC_API_URL`).
- `src/constants/` — Presets geográficos de São Caetano do Sul (`scsNeighborhoods.ts`: Centro, Santa Paula, Barcelona, Santo Antônio, Fundação e Olímpico).
- `src/navigation/` — Stack de autenticação (`Login`, `Cadastro`), stack de listas (`ListsHome`, `ListDetail`, `OptimizeList`) e abas protegidas com tab bar customizada em pílula (`Listas`, `Escanear`, `Histórico` e `Perfil`).
- `src/providers/` — `QueryProvider` do TanStack Query.
- `src/screens/` — Telas do app com o Design System **NuhMercado Fresh Market**:
  - **Listas & Despensa:** *optimistic updates*, busca rápida, chips *"Hora de repor?"* e scanner de código de barras EAN (`BarcodeScannerModal`) com cadastro rápido pré-preenchido via Open Food Facts (`QuickVariantRegisterModal`).
  - **Otimizador ("Onde comprar?"):** ranking de melhor mercado único + comparativo **"1 Mercado vs. 2 Mercados"** (`SplitPlanDetailModal`), selo e filtro de nota mínima (`minRating`: `Qualquer nota`, `★ 3,5+`, `★ 4,0+`, `★ 4,5+`), toggle de endereço salvo/GPS (`expo-location`), detalhamento item-a-item com frescor e preço manual rápido.
  - **Avaliações de Mercados:** `StoreReviewsModal` com médias dos 4 critérios (limpeza, infraestrutura, qualidade e atendimento/caixa), comentários da comunidade e atalho pós-compra após confirmar uma notinha.
  - **Escanear:** seletor **"Notinha fiscal"** (com desfazer baixa automática) e **"Encarte de ofertas"** (`FlyerReviewView` para publicação em lote de promoções).
  - **Histórico:** resumo mensal, variação de preços, alertas de preço-alvo atingidos e comparador rápido por produto (`ProductOffersModal`) com botão *"Avise-me se baixar"*.
  - **Perfil:** preferências de custo/km, tempo/min, economia mínima (`minSplitSavings`), raio e bairros de SCS / GPS opcional.
- `src/theme/tokens.ts` — Tokens visuais **NuhMercado Fresh Market** (paleta `#FAF8F5` / `#16794B` / `#E86F2C` / `#0F766E`, tipografia `Plus Jakarta Sans`, espaçamentos, raios e sombras).

## Como rodar localmente

1. Copie `.env.example` para `.env` e ajuste `EXPO_PUBLIC_API_URL` se necessário:
   - Simulador iOS: `http://localhost:8080`
   - Emulador Android: `http://10.0.2.2:8080`
   - Celular físico (Expo Go): `http://<IP_DA_SUA_MAQUINA>:8080`
2. Inicie o app:
   ```powershell
   npm run start
   ```

## Build de Teste Familiar (EAS Build)

O projeto está configurado com `eas.json` e permissões em português para câmera e galeria (`app.json`, identificador `com.nuhmercado.app`).

1. Faça login na sua conta Expo:
   ```powershell
   npx eas login
   ```
2. Antes de gerar o APK, confira/ajuste `EXPO_PUBLIC_API_URL` no perfil `preview` do `eas.json` para a URL pública do staging.
3. Gere o APK instalável diretamente nos celulares Android da família:
   ```powershell
   npx eas build --profile preview --platform android
   ```

## Verificação de tipos

```powershell
npx tsc --noEmit
```
