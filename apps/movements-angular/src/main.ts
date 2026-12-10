import { bootstrapApplication } from '@angular/platform-browser';
import { MovementsPage } from './app/movements/movements.page';
import { providePromiseApis } from './promise-http.providers';
import { resolveApiConfig } from './pages-demo';

async function start() {
  const apis = await resolveApiConfig();
  return bootstrapApplication(MovementsPage, { providers: [providePromiseApis(apis)] });
}
void start().catch(console.error);
