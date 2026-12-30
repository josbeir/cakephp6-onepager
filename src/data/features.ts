export const book = 'https://book.cakephp.org/6.x/';
export const migration = book + 'appendices/6-0-migration-guide.html';
export const upgrade = book + 'appendices/6-0-upgrade-guide.html';
export const github = 'https://github.com/cakephp/cakephp';
export const release = { version: '6.0' };

export interface Chapter {
  id: string;
  title: string;
  summary: string;
  note: string;
  file: string;
  previous: string;
  current: string;
  docs: string;
  demo?: 'validate' | 'patch' | 'serialize';
}

export const attributes: Chapter[] = [
  {
    id: 'routing', title: 'Routing',
    summary: 'Ever opened a controller, then immediately opened routes.php to figure out which URL calls the action? Now you can put the route right above it.',
    note: 'Your existing routes can stay exactly where they are. Move them over whenever you’re ready.',
    docs: 'development/attribute-routing.html',
    file: 'ArticlesController.php',
    previous: `// config/routes.php
$routes->get('/articles', [
    'controller' => 'Articles',
    'action' => 'index',
]);

// ArticlesController.php
public function index(): void
{
    $this->set('articles', $this->Articles->find());
}`,
    current: `use Cake\\Routing\\Attribute\\Get;

#[Get('/articles')]
public function index(): void
{
    $this->set('articles', $this->Articles->find());
}`,
  },
  {
    id: 'events', title: 'Event listeners',
    summary: 'You can tell what triggers a method just by looking at it.',
    note: 'Add #[EventListener] above the method. If it handles several events, add the attribute again.',
    docs: 'core-libraries/events.html#registering-listeners-with-attributes',
    file: 'ArticleListener.php',
    previous: `public function implementedEvents(): array
{
    return [
        'Article.published' => 'notify',
    ];
}

public function notify(EventInterface $event): void
{
    $this->mailer->send($event->getSubject());
}`,
    current: `use Cake\\Event\\Attribute\\EventListener;

#[EventListener('Article.published')]
public function notify(EventInterface $event): void
{
    $this->mailer->send($event->getSubject());
}`,
  },
  {
    id: 'injection', title: 'Dependency injection',
    summary: 'Sometimes a constructor just needs a value from your configuration.',
    note: 'With contextual attributes, you can teach CakePHP how to find it. Here, a custom #[ConfigValue] attribute reads the feed limit and falls back to 10.',
    docs: 'development/dependency-injection.html#contextual-attributes', file: 'ArticleFeed.php',
    previous: `class ArticleFeed
{
    private int $limit;

    public function __construct()
    {
        $this->limit = Configure::read('Feed.limit') ?? 10;
    }
}`,
    current: `use App\\Attribute\\ConfigValue;

class ArticleFeed
{
    public function __construct(
        #[ConfigValue('Feed.limit')]
        private int $limit = 10,
    ) {}
}`,
  },
  {
    id: 'validation', title: 'Validation', docs: 'orm/validation.html', demo: 'validate',
    summary: 'The rules for your email field fit right above $email. Define them on the entity and bring them into the table’s validator with addFrom().',
    note: 'Go ahead, try a bad email address. This demo runs in your browser.',
    file: 'User.php',
    previous: `// UsersTable.php
public function validationDefault(
    Validator $validator,
): Validator {
    return $validator
        ->notEmptyString('email')
        ->email('email')
        ->maxLength('email', 254);
}`,
    current: `use Cake\\Validation\\Attribute as Validate;

// User.php
#[Validate\\NotEmptyString]
#[Validate\\Email]
#[Validate\\MaxLength(254)]
public protected(set) string $email;

// In UsersTable::validationDefault()
return $validator->addFrom($this->getEntityClass());`,
  },
  {
    id: 'assignment', title: 'Mass assignment', docs: 'orm/entities.html#mass-assignment', demo: 'patch',
    summary: 'An email address? Sure. An admin role? Probably best to keep that one to yourself.',
    note: 'Use #[Patchable] and #[Guarded] to decide which properties submitted data can change.',
    file: 'User.php',
    previous: `protected array $_accessible = [
    'email' => true,
    'role' => false,
];`,
    current: `use Cake\\Datasource\\Attribute\\{Patchable, Guarded};

#[Patchable]
public protected(set) string $email;

#[Guarded]
public protected(set) string $role;`,
  },
  {
    id: 'output', title: 'Serialization', docs: 'orm/entities.html#converting-to-arrays-json', demo: 'serialize',
    summary: 'Your application needs the internal ID. Your API consumers probably don’t.',
    note: 'Keep it out of the response with #[Hidden]. Add a computed display name with #[Virtual].',
    file: 'User.php',
    previous: `protected array $_hidden = ['internal_id'];
protected array $_virtual = ['display_name'];

protected function _getDisplayName(): string
{
    return '@' . $this->username;
}`,
    current: `use Cake\\Datasource\\Attribute\\{Hidden, Virtual};

#[Hidden]
protected int $internal_id;

#[Virtual]
public string $display_name {
    get => '@' . $this->username;
}`,
  },
  {
    id: 'commands', title: 'Console commands', docs: 'console-commands/commands.html',
    summary: 'Open a command class and you can see how to run it before you even get to the first method.',
    note: 'Declare the command name, arguments and options with PHP attributes.',
    file: 'ExportCommand.php',
    previous: `protected function buildOptionParser(
    ConsoleOptionParser $parser,
): ConsoleOptionParser {
    return $parser
        ->addArgument('path', ['required' => true])
        ->addOption('format', ['default' => 'csv']);
}`,
    current: `use Cake\\Console\\Attribute\\{AsCommand, Argument, Option};

#[AsCommand('articles export')]
#[Argument('path', required: true)]
#[Option('format', default: 'csv')]
class ExportCommand extends Command
{
    // Command implementation
}`,
  },
];

export const native: Chapter[] = [
  {
    id: 'entities', title: 'Typed entities', file: 'Article.php',
    summary: 'You know that long block of @property annotations at the top of your entities?',
    note: 'Those fields can now be native PHP properties. Your editor understands their types, and PHP checks the values.',
    docs: 'orm/entities.html',
    previous: `/**
 * @property int $id
 * @property string $title
 */
class Article extends Entity
{
}`,
    current: `class Article extends Entity
{
    public protected(set) int $id;
    public protected(set) string $title;
}`,
  },
  {
    id: 'hooks', title: 'Property hooks', file: 'Article.php',
    summary: 'A display label might come from two fields. A full name might come from three. With PHP property hooks, you can put that logic directly on the property. Reading $article->label works just as you’d expect.',
    note: 'Your existing CakePHP accessors still work, too.',
    docs: 'orm/entities.html',
    previous: `protected function _getLabel(): string
{
    return '#' . $this->id . ' ' . $this->title;
}`,
    current: `public string $label {
    get => '#' . $this->id . ' ' . $this->title;
}`,
  },
  {
    id: 'contracts', title: 'Stronger contracts', file: 'ArticlesController.php',
    summary: 'When you override a framework method, PHP knows a little more about what it should look like.',
    note: 'Typed constants and stricter method signatures help catch incompatible changes earlier.',
    docs: 'appendices/6-0-migration-guide.html#method-signatures',
    previous: `public function beforeFilter(EventInterface $event)
{
    parent::beforeFilter($event);
}`,
    current: `public function beforeFilter(EventInterface $event): void
{
    parent::beforeFilter($event);
}`,
  },
  {
    id: 'nodiscard', title: 'PHP 8.5 warnings', file: 'ArticlesController.php',
    summary: 'Ever added a header to a response and wondered why it never showed up?',
    note: 'You might have forgotten to keep the new response. Thanks to #[NoDiscard], PHP can now warn you when that happens.',
    docs: 'appendices/6-0-migration-guide.html#behavior-changes',
    previous: `// This ignores the new response.
$response->withHeader('X-Articles', 'yes');

return $response;`,
    current: `$response = $response->withHeader('X-Articles', 'yes');

return $response;`,
  },
];
