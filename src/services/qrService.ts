import QRCode from 'qrcode';

export function getPublicAppUrl(reqHost?: string, protocol = 'https'): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  if (reqHost) {
    return `${protocol}://${reqHost}`;
  }
  return 'http://localhost:3000';
}

export async function generateQrDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    width: 300,
    margin: 2,
    color: {
      dark: '#070B14',
      light: '#FFFFFF',
    },
  });
}

export async function generateQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: 'svg',
    width: 300,
    margin: 2,
    color: {
      dark: '#070B14',
      light: '#FFFFFF',
    },
  });
}
