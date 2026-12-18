# @osrs-api/react

React hooks for the [osrs-api](https://github.com/osrs-api/osrs-api) Old School RuneScape data API, built on [`@osrs-api/client`](https://www.npmjs.com/package/@osrs-api/client) and [TanStack Query](https://tanstack.com/query) v5.

```bash
npm install @osrs-api/react @tanstack/react-query
```

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createOsrsApi } from "@osrs-api/client";
import { OsrsApiProvider, useItem, useItems } from "@osrs-api/react";

const queryClient = new QueryClient();
const client = createOsrsApi({ baseUrl: "https://your-osrs-api.example.com" });

export const App = () => (
  <QueryClientProvider client={queryClient}>
    <OsrsApiProvider client={client}>
      <Whip />
    </OsrsApiProvider>
  </QueryClientProvider>
);

function Whip() {
  const { data: whip, isPending, error } = useItem(4151);
  if (isPending) return <p>Loading…</p>;
  if (error) return <p>{error.message}</p>; // OsrsApiError, with .status
  return <p>{whip.name}: {whip.cost} gp</p>;
}
```

| Hook | Fetches |
|---|---|
| `useItem(id)`, `useNpc(id)`, `useObject(id)` | One entity with its relations. Pass `undefined` while the id is unknown and nothing is fetched |
| `useItems(filters?)`, `useNpcs(filters?)`, `useObjects(filters?)` | A page. While the next page or filter loads, the previous result stays in `data` and `isPlaceholderData` is true |
| `useRevision()` | Which game cache the data came from and how the last update went |
| `useOsrsApi()` | The client from the provider, for anything the hooks do not cover |

Every hook takes the usual TanStack Query options as its last argument (`enabled`, `select`, `staleTime`, ...). Data is treated as fresh for 5 minutes, matching the server's `Cache-Control`.

MIT licensed. Not affiliated with Jagex Ltd.
