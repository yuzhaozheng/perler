export function handleApi(req: any, res: any): Promise<boolean>;
export function getAdminKey(): string;
export function announceAdminKey(log?: (line: string) => void): string;
