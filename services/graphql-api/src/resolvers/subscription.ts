/** Subscription domain resolvers (#1388). */
import type { IResolvers } from "@graphql-tools/utils";
import type { Context } from "../types.js";

export const subscriptionResolvers: IResolvers<unknown, Context> = {
  Subscription: {
    campaignUpdated: {
      subscribe(_, { id }, context: Context) {
        return context.pubsub.asyncIterator([`campaign_updated:${id}`]);
      },
      resolve(payload: unknown) {
        return payload;
      },
    },
    campaignStatusChanged: {
      subscribe(_, { id }, context: Context) {
        return context.pubsub.asyncIterator([`campaign_status:${id}`]);
      },
      resolve(payload: unknown) {
        return payload;
      },
    },
    newContribution: {
      subscribe(_, { campaignId }, context: Context) {
        return context.pubsub.asyncIterator([`contribution:${campaignId}`]);
      },
      resolve(payload: unknown) {
        return payload;
      },
    },
    campaignProgressChanged: {
      subscribe(_, { id }, context: Context) {
        return context.pubsub.asyncIterator([`progress:${id}`]);
      },
      resolve(payload: unknown) {
        return payload;
      },
    },
    milestoneReached: {
      subscribe(_, { campaignId }, context: Context) {
        return context.pubsub.asyncIterator([`milestone:${campaignId}`]);
      },
      resolve(payload: unknown) {
        return payload;
      },
    },
  },
};
