/**
 * API type definitions for Weibo API client.
 */

export interface Cookie {
    name: string;
    value: string;
    domain?: string;
    path?: string;
}

export interface CookieHeaderAndXsrf {
    cookieHeader: string;
    xsrfToken: string;
}

export interface StatusIdFields {
    id?: string | number;
    idstr?: string;
    mid?: string | number;
}

// Post/Status Options & Responses

export interface WeiboApiPostOptions {
    text: string;
    cookiesPath: string;
    picId?: string;
    media?: any;
}

export interface WeiboPostResponse {
    ok?: number;
    id?: string | number;
    idstr?: string;
    data?: {
        id?: string | number;
        idstr?: string;
        mid?: string | number;
        [key: string]: unknown;
    };
    canonicalId?: string;
    [key: string]: unknown;
}

export interface WeiboDestroyOptions {
    id: string;
    cookiesPath: string;
}

export interface WeiboDestroyResponse {
    ok?: number;
    id?: string | number;
    idstr?: string;
    mid?: string | number;
    [key: string]: unknown;
}

export interface WeiboShowStatusOptions {
    id: string;
    cookiesPath: string;
    locale?: string;
    isGetLongText?: boolean;
}

export interface WeiboShowStatusResponse {
    ok?: number;
    id?: string | number;
    idstr?: string;
    mid?: string | number;
    mblogid?: string;
    text?: string;
    text_raw?: string;
    longText?: {
        content?: string;
        [key: string]: unknown;
    };
    user?: {
        id?: string | number;
        screen_name?: string;
        [key: string]: unknown;
    };
    [key: string]: unknown;
}

export interface WeiboSetLikeOptions {
    statusId: string;
    cookiesPath: string;
}

export interface WeiboSetLikeResponse {
    id?: string | number;
    idStr?: string;
    attitude?: string;
    attitude_type?: number;
    status?: {
        id?: string | number;
        idstr?: string;
        mid?: string | number;
        liked?: boolean;
        [key: string]: unknown;
    };
    [key: string]: unknown;
}

export interface WeiboRepostOptions {
    statusId: string;
    comment?: string;
    cookiesPath: string;
}

export interface WeiboRepostResponse {
    ok?: number;
    data?: {
        statuses?: {
            id?: string | number;
            idstr?: string;
            mid?: string | number;
            text?: string;
            [key: string]: unknown;
        };
        [key: string]: unknown;
    };
    msg?: string;
    [key: string]: unknown;
}

// Feed/Timeline Options & Responses

export interface WeiboUnreadTimelineOptions {
    cookiesPath: string;
    listId?: string;
    refresh?: number;
    sinceId?: number;
    count?: number;
}

export interface WeiboFeedTimelineOptions {
    cookiesPath: string;
    listId?: string;
    refresh?: number;
    sinceId?: number;
    count?: number;
    fid?: string;
    fastRefresh?: boolean;
}

export interface TimelineCheckResult {
    found: boolean;
    status?: unknown;
}

// Comment Options & Responses

export interface WeiboCreateCommentOptions {
    statusId: string;
    comment: string;
    cookiesPath: string;
}

export interface WeiboCreateCommentResponse {
    ok?: number;
    data?: {
        id?: string | number;
        rootid?: string | number;
        text?: string;
        status?: {
            id?: string | number;
            idstr?: string;
            mid?: string | number;
            [key: string]: unknown;
        };
        [key: string]: unknown;
    };
    msg?: string;
    [key: string]: unknown;
}

// User Options & Responses

export interface WeiboUserInfoResponse {
    ok?: number;
    data?: {
        id?: string | number;
        idstr?: string;
        screen_name?: string;
        [key: string]: unknown;
    };
    [key: string]: unknown;
}
