import { Component, DestroyRef, inject, type OnInit } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AccountsApi } from './accounts-api.service';
import type { Account } from './account.model';
import { accountOperation } from './account-operation';
@Component({
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './accounts.page.html',
})
export class AccountsPage implements OnInit {
  private readonly api = inject(AccountsApi);
  readonly list = accountOperation<Account[]>(inject(DestroyRef));
  ngOnInit() {
    this.load('normal');
  }
  load(scenario: string) {
    this.list.run(() => this.api.list(scenario));
  }
}
