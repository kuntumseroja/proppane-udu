import { createHost } from "./server.js";

const host = await createHost();
const port = Number(process.env.PORT ?? 3000);
await host.listen(port);
console.log(`proppane host listening on :${port}`);
