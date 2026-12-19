# nuhmercado-fe

Aplicativo mobile nativo do **NuhMercado** em **React Native (Expo + TypeScript)**.

## Estrutura Principal

- `src/api/` — Cliente HTTP tipado (`httpClient` com JSON, `FormData` e renovação automática de JWT via refresh token), armazenamento seguro (`secureStorage` / `tokenStore`) e funções de API (`authApi`, `userApi`, `storeApi`, `catalogApi`, `shoppingListApi`, `receiptApi`, `historyApi`, `healthApi`).
- `src/auth/` — `AuthContext` gerenciando sessão persistida com `expo-secure-store` e logout automático em caso de sessão inválida.
- `src/components/` — Componentes reutilizáveis (`AddListItemModal`, `ReceiptReviewView`).
- `src/config/env.ts` — Variáveis de ambiente (`EXPO_PUBLIC_API_URL`).
- `src/navigation/` — Stack de autenticação (`Login`, `Cadastro`), stack de listas (`ListsHome`, `ListDetail`) e abas protegidas (`Listas`, `Escanear`, `Histórico` e `Perfil`).
- `src/providers/` — `QueryProvider` do TanStack Query.
- `src/screens/` — Telas do app (login, cadastro, listas de compras com *optimistic updates*, captura/revisão de notinhas com desfazer baixa automática, histórico de gastos com resumo mensal e variação de preços, e perfil/preferências).
- `src/theme/tokens.ts` — Tokens visuais acessíveis (cores, espaçamentos, raios e tipografia).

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
