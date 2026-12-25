import yaml from 'js-yaml';
import mongoose from 'mongoose';
import { Credentials, Endpoints, Projects } from './config.models.js';
import { getWebchatRules } from './webchatProps';
import { checkIfExternalOrCan } from '../../../lib/scopes';

export default {
    Query: {
        getConfig: async (_root, args, context) => {
            const { projectId, environment, output } = args;
            checkIfExternalOrCan('projects:r', projectId, context.user);
            const query = !environment || environment === 'development'
                ? {
                    $or: [
                        { projectId, environment: { $exists: false } },
                        { projectId, environment: 'development' },
                    ],
                }
                : { projectId, environment };
            const endpointsFetched = await Endpoints.findOne(query)
                .select({ endpoints: 1 }).lean().exec();
            const credentialsFetched = await Credentials.findOne(query)
                .select({ credentials: 1 }).lean().exec();

            const project = await Projects.findOne({ _id: projectId })
                .select({ chatWidgetSettings: 1 }).lean().exec();
            const rules = await getWebchatRules(projectId);
            let { endpoints } = endpointsFetched;
            let { credentials } = credentialsFetched;
            const { chatWidgetSettings } = project;
            const props = { ...chatWidgetSettings, rules };
            credentials = yaml.safeLoad(credentials);
            [
                'rasa_addons.core.channels.webchat.WebchatInput',
                'rasa_addons.core.channels.rest.BotfrontRestInput',
                'rasa_addons.core.channels.webchat_plus.WebchatPlusInput',
                'rasa_addons.core.channels.rest_plus.BotfrontRestPlusInput',
            ].forEach((channel) => {
                if (credentials[channel] !== undefined) {
                    credentials[channel] = { ...(credentials[channel] || {}), props };
                }
            });
            // parse yaml unless yaml query param was passed
            if (output !== 'yaml') {
                endpoints = yaml.safeLoad(endpoints);
                return { endpoints, credentials };
            }
            credentials = yaml.safeDump(credentials, { noRefs: true });

            return { endpoints, credentials };
        },
        healthCheck: async () => (mongoose.connection.readyState === 1),
    },
};
