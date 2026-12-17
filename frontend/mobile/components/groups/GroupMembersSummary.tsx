
import {
    Image,
    StyleSheet,
    Text,
    View,
} from 'react-native';

type GroupMember = {
    id: string;
    name: string;
    avatar: string;
};

type GroupMembersSummaryProps = {
    members: GroupMember[];
    maxVisible?: number;
};

export default function GroupMembersSummary({
    members,
    maxVisible = 5,
}: GroupMembersSummaryProps) {
    const visibleMembers = members.slice(0, maxVisible);

    return (
        <View style={styles.container}>
            {/* MEMBER AVATARS */}
            <View style={styles.avatarContainer}>
                {visibleMembers.map((member, index) => (
                    <Image
                        key={member.id}
                        source={{ uri: member.avatar }}
                        style={[
                            styles.avatar,
                            {
                                marginLeft: index === 0 ? 0 : -10,
                                zIndex: visibleMembers.length - index,
                            },
                        ]}
                    />
                ))}
            </View>

            {/* TOTAL MEMBERS */}
            <Text style={styles.memberCount}>
                {members.length} members
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 22,
        marginTop: 14,
        marginBottom: 16,
    },

    avatarContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },

    avatar: {
        width: 27,
        height: 27,
        borderRadius: 13.5,
        borderWidth: 1,
        borderColor: '#F4F8FA',
        backgroundColor: '#DCE6ED',
    },

    memberCount: {
        fontFamily: 'MontserratRegular',
        fontSize: 10,
        color: '#596C7D',
    },
});