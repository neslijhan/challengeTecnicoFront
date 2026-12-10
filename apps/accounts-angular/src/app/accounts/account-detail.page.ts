import { Component, DestroyRef, inject, type OnInit } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AccountsApi } from './accounts-api.service';
import type { Account } from './account.model';
import type { AccountMovement } from './account-movement.model';
import { accountOperation } from './account-operation';
@Component({
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './account-detail.page.html',
})
export class AccountDetailPage implements OnInit {
  private readonly api = inject(AccountsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly owner = inject(DestroyRef);
  readonly detail = accountOperation<Account>(this.owner);
  readonly movements = accountOperation<AccountMovement[]>(this.owner);
  ngOnInit() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.owner)).subscribe(() => this.load());
  }
  load() {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.detail.run(() => this.api.detail(id));
    this.movements.run(() => this.api.movements(id));
  }
}
