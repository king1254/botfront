import { getConversationsFunnel } from '../mongo/conversationsFunnel';
import { checkIfCan } from '../../../../lib/scopes';

export default {
    Query: {
        async conversationsFunnel(parent, args, context) {
            checkIfCan('analytics:r', args.projectId, context.user._id);
            return getConversationsFunnel(args);
        },
    },
    FunnelResults: {

        matchCount: (parent, args, context, info) => parent.matchCount,
        name: (parent, args, context, info) => parent.name,
        proportion: (parent, args, context, info) => parent.proportion,
    },
};
