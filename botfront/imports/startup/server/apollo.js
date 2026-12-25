import mongoose from 'mongoose';
import { ApolloServer, AuthenticationError } from 'apollo-server-express';
import { WebApp } from 'meteor/webapp';
import { getUser } from 'meteor/apollo';
import { Accounts } from 'meteor/accounts-base';
import axios from 'axios';
import crypto from 'crypto';
import { typeDefs, resolvers } from '../../api/graphql/index';
import { can } from '../../lib/scopes';

const MONGO_URL = process.env.MONGO_URL || `mongodb://localhost:${Number(process.env.METEOR_PORT || 3000) + 1}/meteor`;

export const connectToDb = () => {
    mongoose.connect(MONGO_URL, {
        keepAlive: 1,
        useUnifiedTopology: 1,
        useFindAndModify: 0,
        useNewUrlParser: 1,
        useCreateIndex: 1,
    });
    mongoose.connection.on('error', () => {
        throw new Error(`unable to connect to database: ${MONGO_URL}`);
    });
};

// constant-time comparison with the configured API key; no key configured means no access
const isValidApiKey = (key) => {
    if (!process.env.API_KEY || typeof key !== 'string') return false;
    const expected = Buffer.from(process.env.API_KEY);
    const given = Buffer.from(key);
    return expected.length === given.length && crypto.timingSafeEqual(expected, given);
};

export const runAppolloServer = () => {
    if (!process.env.API_KEY) {
        // eslint-disable-next-line no-console
        console.warn(
            'WARNING: API_KEY is not set. Unauthenticated requests to /graphql (including Rasa) will be rejected. '
            + 'Set the same API_KEY for Botfront and Rasa.',
        );
    }
    const server = new ApolloServer({
        typeDefs,
        resolvers,
        context: async ({ req }) => {
            const { headers: { authorization } } = req;
            let user = await getUser(authorization);
            const isHealthcheck = (req?.method === 'GET' && req?.query?.query === 'query {healthCheck}');
            if (!isHealthcheck && !user && !isValidApiKey(authorization)) throw new AuthenticationError('Unauthorized');
            if (!user) user = Meteor.users.findOne({ username: 'EXTERNAL_CONSUMER' });
            if (!user) {
                Accounts.createUser({ username: 'EXTERNAL_CONSUMER' });
                user = Meteor.users.findOne({ username: 'EXTERNAL_CONSUMER' });
            }
            if (user.username === 'EXTERNAL_CONSUMER' && !can('responses:r', null, user._id)) {
                Meteor.roleAssignment.update(
                    { 'user._id': user._id },
                    { user: { _id: user._id }, scope: null, inheritedRoles: [{ _id: 'responses:r' }] },
                    { upsert: true },
                );
            }
            return ({ user });
        },
    });

    server.applyMiddleware({
        app: WebApp.connectHandlers,
        path: '/graphql',
        bodyParserConfig: { limit: process.env.GRAPHQL_REQUEST_SIZE_LIMIT || '200kb' },
    });

    WebApp.connectHandlers.use('/graphql', (req, res) => {
        if (req.method === 'GET') {
            res.end();
        }
    });

    WebApp.connectHandlers.use('/health', (req, res) => {
        const { authorization } = req.headers;
        const headersObject = authorization ? {
            headers: {
                authorization,
            },
        } : {};
        axios.get('http://localhost:3000/graphql?query=query%20%7BhealthCheck%7D', headersObject).then((response) => {
            // handle success
            if (response.data) {
                if (response.data && response.data.data && response.data.data.healthCheck) {
                    res.statusCode = 200;
                    res.end();
                } else {
                    // DB not connected: answer instead of leaving the request hanging
                    res.statusCode = 503;
                    res.end();
                }
            } else {
                res.statusCode = 401;
                res.end();
            }
        }).catch(function () {
            res.statusCode = 500;
            res.end();
        });
    });
};

Meteor.startup(() => {
    if (Meteor.isServer) {
        connectToDb();
        runAppolloServer();
    }
});
