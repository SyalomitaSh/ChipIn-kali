import { StyleSheet } from 'react-native';
import { Text, View } from '@/components/Themed';

export default function NewScreen() {
    return (
        <View style={styles.container}>
            <Text style={styles.title}>New</Text>
            <Text>Coming Soon</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
    },
});