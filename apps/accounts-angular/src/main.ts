import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withHashLocation } from '@angular/router';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { provideHttpSdk } from '@frontend-platform/http-sdk/angular';
import { isPagesDemo, resolveApiConfig } from './pages-demo';

async function start() {
  const apis = await resolveApiConfig();
  return bootstrapApplication(AppComponent, {
    // El hash permite recargar detalles en Pages sin necesitar reescrituras del servidor.
    providers: [
      provideRouter(routes, ...(isPagesDemo ? [withHashLocation()] : [])),
      provideHttpSdk(apis),
    ],
  });
}
void start().catch(console.error);
