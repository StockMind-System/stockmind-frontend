import { inject, Injectable } from '@angular/core';
import { AuthService } from './auth.service';
import { StorageService } from './storage.service';

interface PendingOperation { key: string; payload: string; }

@Injectable({ providedIn: 'root' })
export class OperationKeysService {
  private readonly auth = inject(AuthService);
  private readonly storage = inject(StorageService);

  prepare(scope: 'sale' | 'inventory', value: unknown): string {
    const name = this.name(scope);
    const payload = JSON.stringify(value);
    const pending = this.storage.get<PendingOperation>(name);
    if (pending) {
      if (pending.payload !== payload)
        throw new Error('Hay una operación pendiente. Reintenta con los mismos datos o solicita su conciliación antes de registrar otra.');
      return pending.key;
    }
    const key = crypto.randomUUID();
    this.storage.set(name, { key, payload });
    return key;
  }

  complete(scope: 'sale' | 'inventory'): void { this.storage.remove(this.name(scope)); }

  matches(scope: 'sale' | 'inventory', value: unknown): boolean {
    if (!this.auth.user()) return false;
    return this.storage.get<PendingOperation>(this.name(scope))?.payload === JSON.stringify(value);
  }

  private name(scope: string): string {
    const actor = this.auth.user()?.id;
    if (!actor) throw new Error('Inicia sesión para registrar la operación.');
    return `stockmind.pending.${actor}.${scope}`;
  }
}
