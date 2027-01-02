import { describe, expect, it } from 'vitest';
import { clientAddress } from './client-address.js';

const proxySecret = 'a-shared-secret-of-the-web';
const vercel = { proxySecret, behindVercel: true };
const from = (headers: Record<string, string>, socketAddress = '10.0.0.1') => ({
  headers,
  socketAddress,
});

describe('clientAddress', () => {
  it('believes the shopper address only from whoever holds the secret', () => {
    const shopper = { 'x-shopper-ip': '203.0.113.7', 'x-real-ip': '198.51.100.1' };

    expect(
      clientAddress(from({ ...shopper, 'x-concierge-proxy-secret': proxySecret }), vercel),
    ).toBe('203.0.113.7');
    expect(clientAddress(from({ ...shopper, 'x-concierge-proxy-secret': 'guess' }), vercel)).toBe(
      '198.51.100.1',
    );
    expect(clientAddress(from(shopper), vercel)).toBe('198.51.100.1');
    expect(clientAddress(from(shopper), { proxySecret: undefined, behindVercel: true })).toBe(
      '198.51.100.1',
    );
  });

  it('ignores a forwarded value that is not an address', () => {
    const headers = { 'x-shopper-ip': 'anything', 'x-concierge-proxy-secret': proxySecret };

    expect(clientAddress(from(headers), vercel)).toBe('10.0.0.1');
  });

  it('ignores x-real-ip outside Vercel, where a client can write it', () => {
    const request = from({ 'x-real-ip': '198.51.100.1' }, '::ffff:127.0.0.1');

    expect(clientAddress(request, { proxySecret, behindVercel: false })).toBe('127.0.0.1');
  });

  it('counts a whole IPv6 /64 as one client', () => {
    const address = (ip: string) => clientAddress(from({}, ip), vercel);

    expect(address('2001:db8:1:2::1')).toBe(address('2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd'));
    expect(address('2001:db8:1:2::1')).not.toBe(address('2001:db8:1:3::1'));
  });
});
