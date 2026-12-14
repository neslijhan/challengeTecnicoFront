import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { createMovementForm } from './movement.form';
import type { HttpError } from '@neslijhan/http-sdk';
import { presentHttpError } from '../../http-error.presentation';
import {
  DEMO_SESSION,
  MOVEMENTS_HTTP,
  PRODUCTS_HTTP,
  loadingSignal,
} from '../../promise-http.providers';
import type { SessionMode } from '../../demo-session';
import { createMovementsApi, type MovementQuery } from './movements-api';
import {
  toCents,
  type CreateMovement,
  type Movement,
  type MovementAccount,
} from './movement.model';
import { promiseOperation } from './promise-operation';

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

@Component({
  selector: 'app-root',
  imports: [DatePipe, ReactiveFormsModule],
  templateUrl: './movements.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MovementsPage {
  readonly accountsUrl = 'http://localhost:4200';
  private readonly owner = inject(DestroyRef);
  private readonly productsClient = inject(PRODUCTS_HTTP);
  private readonly movementsClient = inject(MOVEMENTS_HTTP);
  private readonly api = createMovementsApi(this.productsClient, this.movementsClient);
  readonly session = inject(DEMO_SESSION);
  readonly accounts = promiseOperation<MovementAccount[]>(this.owner);
  readonly list = promiseOperation<Movement[]>(this.owner);
  readonly detail = promiseOperation<Movement>(this.owner);
  readonly selectedMovementId = signal<string | undefined>(undefined);
  private detailOpener: HTMLButtonElement | undefined;
  readonly detailAccount = computed(() => {
    const movement = this.detail.data();
    return this.accounts.data()?.find((account) => account.id === movement?.accountId);
  });
  readonly create = promiseOperation<Movement>(this.owner);
  readonly sessionFailure = computed(() =>
    [
      this.list.failure(),
      this.accounts.failure(),
      this.detail.failure(),
      this.create.failure(),
    ].find((failure) => failure?.kind === 'http' && failure.details.status === 401),
  );
  readonly sessionError = computed(() => {
    const notice = this.session.notice();
    const failure = this.sessionFailure();
    return notice && failure ? presentHttpError(failure) : notice;
  });
  readonly query = signal<MovementQuery>({
    scenario: 'normal',
    accountId: '',
    q: '',
    page: 1,
    pageSize: 3,
    timeout: 5000,
  });
  readonly form = createMovementForm(() => this.accounts.data() ?? []);
  readonly submitting = signal(false);
  private readonly productsLoading = loadingSignal(this.productsClient.loading, this.owner);
  private readonly movementsLoading = loadingSignal(this.movementsClient.loading, this.owner);
  readonly activeCount = computed(
    () => this.productsLoading().activeCount + this.movementsLoading().activeCount,
  );
  readonly canRegister = computed(
    () =>
      this.accounts.status() === 'success' && !!this.accounts.data()?.length && !this.submitting(),
  );

  constructor() {
    this.loadAccounts();
    this.loadList();
  }

  money(cents: number) {
    return currency.format(cents / 100);
  }

  /** El aviso de sesión reúne los 401 concurrentes sin repetir el mismo error en cada sección. */
  showOperationError(failure: HttpError | undefined) {
    return !this.session.notice() || failure?.details.status !== 401;
  }

  loadAccounts() {
    void this.accounts
      .run((signal) => this.api.accounts(signal))
      .then((accounts) => {
        if (!accounts || this.owner.destroyed) return;
        const account = this.form.controls.accountId;
        if (!accounts.some((item) => item.id === account.value))
          account.setValue(accounts[0]?.id ?? '');
        account.updateValueAndValidity();
      });
  }

  loadList() {
    // El detalle pertenece al contexto del historial que se está consultando.
    this.resetDetail();
    const query = this.query();
    void this.list.run((signal) => this.api.list(query, signal));
  }

  updateQuery(patch: Partial<MovementQuery>) {
    this.query.update((value) => ({ ...value, ...patch, page: 1 }));
    this.loadList();
  }

  changePage(delta: number) {
    this.query.update((value) => ({ ...value, page: Math.max(1, value.page + delta) }));
    this.loadList();
  }

  showDetail(id: string, opener?: HTMLButtonElement) {
    // Un reintento conserva el botón original; cambiar de movimiento sustituye esa referencia.
    if (opener || this.selectedMovementId() !== id) this.detailOpener = opener;
    this.selectedMovementId.set(id);
    const query = this.query();
    void this.detail.run((signal) => this.api.detail(id, query, signal));
  }

  closeDetail() {
    const opener = this.detailOpener;
    this.resetDetail();
    // El historial sigue en el DOM: el foco se puede restituir sin temporizadores.
    if (opener?.isConnected) opener.focus();
  }

  private resetDetail() {
    this.detailOpener = undefined;
    this.selectedMovementId.set(undefined);
    this.detail.reset();
  }

  selectSession(mode: string) {
    if (!['valid', 'expired', 'readonly', 'anonymous'].includes(mode) || this.submitting()) return;
    this.session.select(mode as SessionMode);
    this.create.reset();
    this.loadAccounts();
    this.loadList();
  }

  async submit() {
    if (this.submitting() || !this.canRegister()) return;
    this.form.controls.accountId.updateValueAndValidity();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const amount = toCents(value.amount);
    if (amount === undefined) return;
    const body: CreateMovement = { ...value, amount, description: value.description.trim() };
    // La guarda se fija antes del primer await, también ante envíos programáticos consecutivos.
    this.submitting.set(true);
    const query = this.query();
    try {
      const result = await this.create.run((signal) => this.api.create(body, query, signal));
      if (result && !this.owner.destroyed) {
        this.form.reset({ accountId: this.accounts.data()?.[0]?.id ?? '' });
        this.loadList();
      }
    } finally {
      if (!this.owner.destroyed) this.submitting.set(false);
    }
  }
}
