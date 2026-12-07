const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export const formatINR = (v: number) => inr.format(v);

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");
