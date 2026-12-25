// The public build, `VITE_PUBLIC=1`. Without the variable nothing changes.
export const PUBLIC: boolean = (import.meta.env.VITE_PUBLIC as string | undefined) === '1';
