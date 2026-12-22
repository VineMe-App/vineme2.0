import React, { useMemo } from 'react';
import qrCode from 'qrcode-generator';
import { SvgXml } from 'react-native-svg';
import { View } from 'react-native';
import { useTheme } from '@/theme/provider/useTheme';

export function TicketCode({ code, label }: { code: string; label: string }) {
  const { spacing } = useTheme();
  const xml = useMemo(() => {
    const qr = qrCode(0, 'M');
    qr.addData(code);
    qr.make();
    return qr.createSvgTag({ scalable: true });
  }, [code]);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ alignItems: 'center' }}
    >
      <SvgXml xml={xml} width={spacing[48]} height={spacing[48]} />
    </View>
  );
}
