import { timingSafeEqual, createHash } from 'node:crypto';
import { isIPv4, isIPv6 } from 'node:net';

export const SHOPPER_IP_HEADER = 'x-shopper-ip';
export const PROXY_SECRET_HEADER = 'x-concierge-proxy-secret';

const IPV4_MAPPED = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;
const IPV6_GROUPS = 8;
const IPV6_NETWORK_GROUPS = 4;

export interface ClientRequest {
  headers: Record<string, string | string[] | undefined>;
  socketAddress: string | undefined;
}

export interface AddressTrust {
  /** Shared with the web server: only its holder can say who the shopper is. */
  proxySecret: string | undefined;
  /** Vercel overwrites `x-real-ip`, so a client cannot choose it there. */
  behindVercel: boolean;
}

/** The address that a request is counted against. */
export function clientAddress(request: ClientRequest, trust: AddressTrust): string {
  const header = (name: string) => {
    const value = request.headers[name];
    return typeof value === 'string' ? value : undefined;
  };

  if (trust.proxySecret && sameSecret(header(PROXY_SECRET_HEADER), trust.proxySecret)) {
    const shopper = header(SHOPPER_IP_HEADER);
    if (shopper && (isIPv4(shopper) || isIPv6(shopper))) return network(shopper);
  }

  const address = (trust.behindVercel && header('x-real-ip')) || request.socketAddress;
  return address ? network(address) : 'unknown';
}

function sameSecret(received: string | undefined, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return received !== undefined && timingSafeEqual(digest(received), digest(expected));
}

/** One IPv6 client owns a whole /64, so it is counted as one. */
function network(address: string): string {
  const mapped = IPV4_MAPPED.exec(address)?.[1];
  if (mapped) return mapped;
  if (!isIPv6(address)) return address;

  const [head, tail] = address.split('%')[0].toLowerCase().split('::');
  const groups = (part: string | undefined) => (part ? part.split(':') : []);
  const zeros = tail === undefined ? 0 : IPV6_GROUPS - groups(head).length - groups(tail).length;

  return [...groups(head), ...Array<string>(Math.max(zeros, 0)).fill('0'), ...groups(tail)]
    .slice(0, IPV6_NETWORK_GROUPS)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':');
}
