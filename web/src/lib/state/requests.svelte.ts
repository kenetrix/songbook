import { listRequests } from '../api/requests';
import type { SongRequest } from '../api/types';

/** Song requests of the current user, or all pending ones for admins. */
class Requests {
  items = $state.raw<SongRequest[]>();
  readonly pendingCount = $derived(this.items?.filter((r) => r.status === 'pending').length ?? 0);

  async load() {
    this.items = await listRequests();
  }
}

export const requests = new Requests();
