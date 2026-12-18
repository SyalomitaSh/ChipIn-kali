
import {
    StyleSheet,
    Text,
    View,
} from 'react-native';

import AppButton from '@/components/ui/AppButton';

type OutstandingBalanceCardProps = {
    balance: number;
    onSettleUp: () => void;
};

export default function OutstandingBalanceCard({
    balance,
    onSettleUp,
}: OutstandingBalanceCardProps) {
    const formattedBalance = `Rp${balance.toLocaleString('id-ID')}`;

    return (
        <View style={styles.card}>
            <Text style={styles.label}>
                Your outstanding balance
            </Text>

            <Text style={styles.balance}>
                {formattedBalance}
            </Text>

            <AppButton
                title="Settle Up"
                variant="primary"
                size="medium"
                onPress={onSettleUp}
                style={styles.settleButton}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 14,
        width: '100%',
    },

    label: {
        fontFamily: 'MontserratRegular',
        fontSize: 10,
        color: '#172D42',
    },

    balance: {
        fontFamily: 'MontserratBold',
        fontSize: 22,
        lineHeight: 30,
        color: '#30547C',
        marginTop: 4,
        marginBottom: 12,
    },

    settleButton: {
        minHeight: 42,
        marginBottom: 0,
    },
});