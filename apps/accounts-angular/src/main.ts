import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { provideHttpSdk } from '@frontend-platform/http-sdk/angular';
import { apiConfig } from './api-config';
bootstrapApplication(AppComponent, {
  providers: [provideRouter(routes), provideHttpSdk(apiConfig)],
}).catch(console.error);
