import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'qrcode';
import Svg, { Path, Rect } from 'react-native-svg';

type QRCodeSvgProps = {
  value: string;
  size?: number;
  color?: string;
  backgroundColor?: string;
  quietZoneModules?: number;
};

export default function QRCodeSvg({
  value,
  size = 180,
  color = '#111827',
  backgroundColor = '#FFFFFF',
  quietZoneModules = 2,
}: QRCodeSvgProps) {
  const { pathData, totalModules } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const total = count + quietZoneModules * 2;
    const commands: string[] = [];

    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (qr.modules.get(row, col)) {
          const x = col + quietZoneModules;
          const y = row + quietZoneModules;
          commands.push(`M${x},${y}h1v1h-1z`);
        }
      }
    }

    return {
      pathData: commands.join(''),
      totalModules: total,
    };
  }, [value, quietZoneModules]);

  return (
    <View style={[styles.wrapper, { width: size, height: size }]}>
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${totalModules} ${totalModules}`}
      >
        <Rect
          x={0}
          y={0}
          width={totalModules}
          height={totalModules}
          fill={backgroundColor}
        />
        <Path d={pathData} fill={color} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
