import { Injectable } from '@angular/core';
import { HttpError } from '@frontend-platform/http-sdk';
import { injectHttpClient } from '@frontend-platform/http-sdk/angular';
import { map, type Observable } from 'rxjs';
import { decodeAccount, decodeAccounts, type Account } from './account.model';
import { decodeAccountMovements, type AccountMovement } from './account-movement.model';
@Injectable()
export class AccountsApi {
  private readonly products = injectHttpClient('products');
  private readonly movementClient = injectHttpClient('movements');
  list(scenario: string): Observable<Account[]> {
    return this.products.get('/accounts', { query: { scenario }, decode: decodeAccounts }).pipe(
      map(({ data }) => {
        if (data === undefined) throw new HttpError('SDK_RESPONSE_INVALID');
        return data;
      }),
    );
  }
  detail(id: string): Observable<Account> {
    return this.products.get(`/accounts/${encodeURIComponent(id)}`, { decode: decodeAccount }).pipe(
      map(({ data }) => {
        if (data === undefined) throw new HttpError('SDK_RESPONSE_INVALID');
        return data;
      }),
    );
  }

  /** La segunda API aporta movimientos; la selección de rutas permanece en el consumidor. */
  movements(accountId: string): Observable<AccountMovement[]> {
    return this.movementClient
      .get('/movements', {
        query: { accountId },
        decode: decodeAccountMovements,
      })
      .pipe(
        map(({ data }) => {
          if (data === undefined) throw new HttpError('SDK_RESPONSE_INVALID');
          return data;
        }),
      );
  }
}
