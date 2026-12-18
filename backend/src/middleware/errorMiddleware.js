import { STATUS_CODES } from "node:http";

export const notFoundHandler = (req, res) => {
    return res.status(404).json({
        success: false,
        message: "API endpoint not found.",
        requestId: req.requestId || null,
    });
};

export const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    const requestedStatus = err.statusCode ?? err.status;

    let statusCode =
        Number.isInteger(requestedStatus) &&
        requestedStatus >= 400 &&
        requestedStatus <= 599
            ? requestedStatus
            : 500;

    let message = STATUS_CODES[statusCode] || "Request failed.";

    if (err.name === "ValidationError") {
        statusCode = 400;
        message = "Invalid request data.";
    } else if (err.name === "CastError") {
        statusCode = 400;
        message = "Invalid data format or ID.";
    } else if (err.code === 11000) {
        statusCode = 409;
        message = "A record with this value already exists.";
    } else if (err.type === "entity.parse.failed") {
        statusCode = 400;
        message = "Invalid JSON request body.";
    }

    if (statusCode >= 500) {
        console.error(JSON.stringify({
            type: "http.error",
            requestId: req.requestId || null,
            statusCode,
            errorName: err.name || "Error",
        }));
        message = "Internal server error.";
    }

    return res.status(statusCode).json({
        success: false,
        message,
        requestId: req.requestId || null,
    });
};