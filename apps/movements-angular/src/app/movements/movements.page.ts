import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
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

/** Lee y valida únicamente los campos del registro de movimientos. */
function readMovementForm(
  form: HTMLFormElement,
  accounts: readonly MovementAccount[] | undefined,
): CreateMovement | undefined {
  const fields = new FormData(form);
  const amount = toCents(String(fields.get('amount') ?? ''));
  const accountId = String(fields.get('accountId') ?? '');
  const description = String(fields.get('description') ?? '').trim();
  const type = fields.get('type');
  if (
    amount === undefined ||
    !description ||
    description.length > 100 ||
    !accounts?.some((account) => account.id === accountId) ||
    (type !== 'DEPOSIT' && type !== 'WITHDRAWAL')
  )
    return undefined;
  return { accountId, amount, description, type };
}

@Component({
  selector: 'app-root',
  imports: [DatePipe],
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
  readonly formError = signal('');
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
    void this.accounts.run((signal) => this.api.accounts(signal));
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
    this.formError.set('');
    this.loadAccounts();
    this.loadList();
  }

  async submit(event: Event) {
    event.preventDefault();
    if (this.submitting() || !this.canRegister() || !(event.target instanceof HTMLFormElement))
      return;
    const form = event.target;
    const body = readMovementForm(form, this.accounts.data());
    if (!body) {
      this.formError.set(
        'Ingresa una cuenta, un importe válido y una descripción de hasta 100 caracteres.',
      );
      return;
    }
    this.formError.set('');
    // La guarda se fija antes del primer await, también ante envíos programáticos consecutivos.
    this.submitting.set(true);
    const query = this.query();
    try {
      const result = await this.create.run((signal) => this.api.create(body, query, signal));
      if (result && !this.owner.destroyed) {
        form.reset();
        this.loadList();
      }
    } finally {
      if (!this.owner.destroyed) this.submitting.set(false);
    }
  }
}
