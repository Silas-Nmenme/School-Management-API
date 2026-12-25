const { AsyncLocalStorage } = require('async_hooks');
// Holds the school of the current request so emails can carry its name and links
module.exports = new AsyncLocalStorage();
