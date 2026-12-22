import { formatEther } from 'viem';

export function generateDynamicOGUrl({
  type,
  imageFormat = 'og',
  dataObject,
}: {
  type: 'bounty' | 'account';
  imageFormat?: 'og' | 'preview';
  dataObject: any;
}): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://poidh.xyz';

  const params = new URLSearchParams(dataObject);
  if (type === 'bounty') {
    // Only change the image cache key when the displayed USD cents change.
    const amount = params.get('amount') ?? '';
    const rate = Number(params.get('currencyRate'));
    if (/^\d{1,78}$/.test(amount) && Number.isFinite(rate) && rate > 0) {
      const usd = (Number(formatEther(BigInt(amount))) * rate).toFixed(2);
      if (/^\d+\.\d{2}$/.test(usd)) {
        params.delete('currencyRate');
        params.set('usd', usd);
      }
    }
  }
  return `${baseUrl.replace(/\/$/, '')}/api/og/${type}?${params}&imageFormat=${imageFormat}${type === 'bounty' ? '&v=4' : ''}`;
}
