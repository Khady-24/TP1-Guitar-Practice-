import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable } from 'rxjs';
import { FriendLists, UserSearchResult } from '../../shared/models/friend.model';
import { FriendService } from '../../shared/services/friend.service';

const EMPTY_LISTS: FriendLists = { friends: [], received: [], sent: [] };

/** Friends page: find musicians, answer invitations and manage my friends. */
@Component({
  imports: [ReactiveFormsModule, DatePipe],
  templateUrl: './friends-page.html',
  styleUrl: './friends-page.css',
})
export class FriendsPageComponent {
  private readonly service = inject(FriendService);
  private readonly snackBar = inject(MatSnackBar);

  readonly lists = signal<FriendLists>(EMPTY_LISTS);
  readonly loading = signal(false);
  readonly listError = signal('');

  readonly query = new FormControl('', { nonNullable: true });
  readonly results = signal<UserSearchResult[] | null>(null);
  readonly searchError = signal('');
  private lastQuery = '';

  /** Id (user or invitation) of the action in progress, to disable its buttons. */
  readonly busyId = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.listError.set('');
    this.service.lists().subscribe({
      next: (lists) => {
        console.debug('[FriendsPage] Amis chargés', lists.friends.length);
        this.lists.set(lists);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('[FriendsPage] Chargement impossible', error);
        this.listError.set(error.error?.message ?? 'Impossible de charger vos amis.');
        this.loading.set(false);
      },
    });
  }

  search(): void {
    const q = this.query.value.trim();
    if (q.length < 2) {
      this.searchError.set('Saisissez au moins 2 caractères.');
      return;
    }
    this.lastQuery = q;
    this.searchError.set('');
    this.service.searchUsers(q).subscribe({
      next: (users) => {
        console.debug('[FriendsPage] Utilisateurs trouvés', users.length);
        this.results.set(users);
      },
      error: (error: HttpErrorResponse) => {
        console.error('[FriendsPage] Recherche impossible', error);
        this.searchError.set(error.error?.message ?? 'La recherche a échoué.');
      },
    });
  }

  invite(user: UserSearchResult): void {
    this.run(user.id, this.service.invite(user.id), (friendship) =>
      friendship.status === 'friend'
        ? `${user.name} vous avait déjà invité : vous êtes maintenant amis.`
        : `Invitation envoyée à ${user.name}.`,
    );
  }

  accept(requestId: string, name: string): void {
    this.run(requestId, this.service.accept(requestId), () => `Vous êtes maintenant ami avec ${name}.`);
  }

  decline(requestId: string, name: string): void {
    this.run(requestId, this.service.cancel(requestId), () => `Invitation de ${name} refusée.`);
  }

  cancel(requestId: string, name: string): void {
    this.run(requestId, this.service.cancel(requestId), () => `Invitation à ${name} annulée.`);
  }

  remove(userId: string, name: string): void {
    if (!confirm(`Retirer ${name} de vos amis ?`)) return;
    this.run(userId, this.service.remove(userId), () => `${name} a été retiré de vos amis.`);
  }

  /**
   * Runs one action, then refreshes the lists and the current search results
   * so every button reflects the new relationship.
   */
  private run<T>(id: string, action: Observable<T>, message: (result: T) => string): void {
    if (this.busyId()) return;
    this.busyId.set(id);
    action.subscribe({
      next: (result) => {
        this.busyId.set(null);
        this.snackBar.open(message(result), 'OK', { duration: 4000 });
        this.load();
        if (this.results()) this.refreshResults();
      },
      error: (error: HttpErrorResponse) => {
        console.error('[FriendsPage] Action impossible', error);
        this.busyId.set(null);
        this.snackBar.open(error.error?.message ?? "L'action a échoué.", 'OK', { duration: 4000 });
        this.load();
      },
    });
  }

  private refreshResults(): void {
    this.service.searchUsers(this.lastQuery).subscribe({
      next: (users) => this.results.set(users),
      error: (error) => console.error('[FriendsPage] Actualisation de la recherche impossible', error),
    });
  }
}
