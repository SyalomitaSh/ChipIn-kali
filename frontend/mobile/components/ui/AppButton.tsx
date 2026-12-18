
import { ReactNode } from 'react';
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    View,
    ViewStyle,
} from 'react-native';

import { FontFamilies, Radius, ThemeColors } from '@/constants/theme';

type AppButtonProps = {
    title: string;
    onPress: () => void;
    variant?: 'primary' | 'secondary' | 'outline' | 'danger';
    size?: 'small' | 'medium' | 'large';
    icon?: ReactNode;
    loading?: boolean;
    disabled?: boolean;
    style?: ViewStyle;
};

export default function AppButton({
    title,
    onPress,
    variant = 'primary',
    size = 'medium',
    icon,
    loading = false,
    disabled = false,
    style,
}: AppButtonProps) {
    const isDisabled = disabled || loading;

    const getTextColor = () => {
        switch (variant) {
            case 'primary':
            case 'danger':
                return ThemeColors.textOnPrimary;
            case 'secondary':
            case 'outline':
                return ThemeColors.primary;
        }
    };

    return (
        <Pressable
            onPress={onPress}
            disabled={isDisabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: isDisabled, busy: loading }}
            style={({ pressed }) => [
                styles.button,
                styles[`${variant}Button`],
                styles[`${size}Button`],
                pressed && !isDisabled && styles.pressed,
                isDisabled && styles.disabled,
                style,
            ]}
        >
            {loading ? (
                <ActivityIndicator color={getTextColor()} />
            ) : (
                <View style={styles.content}>
                    {icon && <View style={styles.icon}>{icon}</View>}

                    <Text
                        style={[
                            styles.buttonText,
                            styles[`${size}Text`],
                            { color: getTextColor() },
                        ]}
                    >
                        {title}
                    </Text>
                </View>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    button: {
        width: '100%',
        borderRadius: Radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
    },

    // Variants
    primaryButton: {
        backgroundColor: ThemeColors.primary,
    },

    secondaryButton: {
        backgroundColor: ThemeColors.primarySoft,
    },

    outlineButton: {
        backgroundColor: ThemeColors.surface,
        borderWidth: 1,
        borderColor: ThemeColors.primary,
    },

    dangerButton: {
        backgroundColor: ThemeColors.danger,
    },

    // Sizes
    smallButton: {
        minHeight: 38,
        paddingVertical: 8,
    },

    mediumButton: {
        minHeight: 46,
        paddingVertical: 12,
    },

    largeButton: {
        minHeight: 50,
        paddingVertical: 14,
    },

    // Content
    content: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },

    icon: {
        marginRight: 8,
    },

    buttonText: {
        fontFamily: FontFamilies.semiBold,
        textAlign: 'center',
    },

    smallText: {
        fontSize: 12,
    },

    mediumText: {
        fontSize: 14,
    },

    largeText: {
        fontSize: 14,
    },

    pressed: {
        opacity: 0.82,
    },

    disabled: {
        opacity: 0.5,
    },
});
