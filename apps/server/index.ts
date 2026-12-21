import { createHost } from "./server.ts";

const port = Number(process.env.PORT ?? 3001);
createHost().http.listen(port, () => {
  console.log("Servidor da Vigília na porta", port);
});
