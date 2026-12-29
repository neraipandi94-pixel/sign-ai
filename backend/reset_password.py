from getpass import getpass
from app.database.database import database_connection
from app.services.auth import _password_hash

username = "neraipandi94"

new_password = getpass("Enter new password: ")
confirm_password = getpass("Confirm new password: ")

if len(new_password) < 12:
    print("Password must contain at least 12 characters.")
elif new_password != confirm_password:
    print("Passwords do not match.")
else:
    with database_connection() as connection:
        user = connection.execute(
            "SELECT id FROM users WHERE username = ? COLLATE NOCASE",
            (username,)
        ).fetchone()

        if user is None:
            print("Account not found.")
        else:
            connection.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (_password_hash(new_password), user["id"])
            )
            connection.execute(
                "DELETE FROM auth_sessions WHERE user_id = ?",
                (user["id"],)
            )
            print("Password reset successful!")
