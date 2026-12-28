import { setConnectionHandler } from '../api/client';

/** Whether the server could be reached last time. */
class Connection {
  offline = $state(false);

  constructor() {
    setConnectionHandler((reached) => (this.offline = !reached));
  }
}

export const connection = new Connection();
