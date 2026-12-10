import { bootstrapApplication } from '@angular/platform-browser';
import { MovementsPage } from './app/movements/movements.page';
import { providePromiseApis } from './promise-http.providers';

void bootstrapApplication(MovementsPage, {
  providers: [providePromiseApis()],
}).catch(console.error);
