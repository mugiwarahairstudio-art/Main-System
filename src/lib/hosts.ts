/** The POS and dashboard live on their own address, apart from the public website. */
export const POS_HOST = "pos.mugiwara-hairstudio.com";
export const SITE_HOST = "www.mugiwara-hairstudio.com";
export const isPosHost = (host: string) => host.startsWith("pos.");
