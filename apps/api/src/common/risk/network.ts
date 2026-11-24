import { isIPv4, isIPv6 } from 'node:net';

/**
 * "1.2.3.4", "::ffff:1.2.3.4" and "[2001:db8::1]" are written differently but some are the same
 * address. Returns one canonical spelling, or null when it isn't an IP at all.
 */
export function normalizeIp(ip: string | undefined): string | null {
    if (!ip) return null;
    let address = ip.trim().replace(/^\[(.*)\]$/, '$1').split('%')[0]!.toLowerCase(); // drop brackets and zone id (fe80::1%eth0)

    // An IPv4 client reaching a dual-stack (IPv4 + IPv6) server shows up as ::ffff:1.2.3.4
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(address);
    if (mapped) address = mapped[1]!;

    if (isIPv4(address)) return address;
    if (isIPv6(address)) return expandIPv6(address).join(':');
    return null;
}

export type ClientNetwork = { key: string; kind: 'ipv4' | 'ipv6' };

/**
 * Who is "the same network" for abuse limits:
 *  - IPv6: the /64 block. Indian ISPs (Jio, Airtel) give each home connection or phone its own /64,
 *    and the device picks addresses inside it freely, so the full address would be too narrow.
 *  - IPv4: the full address. Often shared by many homes behind the ISP's NAT (CGNAT), so callers
 *    should give IPv4 a much looser limit.
 */
export function clientNetwork(ip: string | undefined): ClientNetwork | null {
    const address = normalizeIp(ip);
    if (!address) return null;
    if (isIPv4(address)) return { key: `ipv4:${address}`, kind: 'ipv4' };
    return { key: `ipv6:${address.split(':').slice(0, 4).join(':')}::/64`, kind: 'ipv6' };
}

/** "2001:db8::1" → ["2001","db8","0","0","0","0","0","1"]. Expects an address that passed isIPv6. */
function expandIPv6(address: string): string[] {
    // An IPv4 tail ("::1.2.3.4") becomes the two hex groups it stands for
    const v4Tail = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(address);
    if (v4Tail) {
        const [a, b, c, d] = v4Tail[1]!.split('.').map(Number) as [number, number, number, number];
        address = `${address.slice(0, -v4Tail[1]!.length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
    }

    const [head, tail] = address.split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    // Only "::" leaves a gap; fill it with zero groups up to 8
    const groups = tail === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right];
    return groups.map((g) => parseInt(g, 16).toString(16));
}
