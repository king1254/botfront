/* eslint-disable no-unused-vars */
import {
    getTracker,
    upsertTrackerStore,
} from '../mongo/trackerStore';
import { checkIfExternalOrCan } from '../../../../lib/scopes';

export default {
    Query: {
        async trackerStore(_, args, context) {
            checkIfExternalOrCan('incoming:r', args.projectId, context.user);
            return getTracker(args.senderId, args.projectId, args.after, args.maxEvents);
        },
    },
    Mutation: {
        async insertTrackerStore(_, args, context) {
            checkIfExternalOrCan('incoming:w', args.projectId, context.user);
            const response = await upsertTrackerStore(args);
            return response;
        },
        async updateTrackerStore(_, args, context) {
            checkIfExternalOrCan('incoming:w', args.projectId, context.user);
            const response = await upsertTrackerStore(args);
            return response;
        },
    },
    trackerStoreInfo: {
        tracker: (parent, _, __) => parent.tracker,
        lastIndex: (parent, _, __) => parent.trackerLen,
        lastTimestamp: (parent, _, __) => parent.lastTimeStamp,
    },
};
