const errorHandler = require('../../../src/middleware/errorHandler');

describe('errorHandler auth errors', () => {
  let response;

  beforeEach(() => {
    response = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns a descriptive email conflict for a Prisma unique constraint', () => {
    errorHandler(
      {
        name: 'PrismaClientKnownRequestError',
        code: 'P2002',
        meta: { target: ['email'] },
        message: 'Unique constraint failed',
      },
      { method: 'POST', url: '/api/v1/auth/register' },
      response,
      jest.fn(),
    );

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          message: 'An account with this email already exists.',
        }),
      }),
    );
  });

  it('reports transaction acquisition failures as retryable database errors', () => {
    errorHandler(
      {
        name: 'PrismaClientKnownRequestError',
        code: 'P2028',
        message: 'Unable to start a transaction in the given time.',
      },
      { method: 'POST', url: '/api/v1/auth/register' },
      response,
      jest.fn(),
    );

    expect(response.status).toHaveBeenCalledWith(503);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          message: 'The database is temporarily busy. Please try again.',
        }),
      }),
    );
  });
});
