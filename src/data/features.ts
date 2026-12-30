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
    summary: 'Put #[Get] or #[Post] on an action. Group routes with #[Scope] or map a resource controller with #[Resource].',
    note: 'Enable discovery with connectAttributes(). Keep your existing routes alongside attributes, or drop config/routes.php once every route uses attributes.',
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
    summary: 'Read the subscription and its handler together. Repeat the attribute to listen for several events.',
    note: 'Configure the listener paths in AttributeResolver, then register them with EventManager::registerAttributeListeners().',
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
    summary: 'Let a custom attribute read the parameter type, name or default when it resolves a dependency.',
    note: 'ConfigValue is an application-defined attribute implementing ContextualAttributeInterface. Its resolver can fall back to the parameter default.',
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
    summary: 'Declare validation rules on the properties they describe. Import them into the table validator before assigning data.',
    note: 'Try a sample address below. This browser example illustrates the rule and does not run the PHP validator.',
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
    summary: 'Mark fields that can be filled from submitted data where the properties are declared.',
    note: 'In this example, a form can update the email address. The guarded role stays unchanged.',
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
    summary: 'Choose which fields appear in arrays and JSON directly on the stored property or computed getter.',
    note: 'A hidden value stays available to your PHP code. A virtual property can appear in the serialized result.',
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
    summary: 'Describe a command, its arguments and its options above the command class.',
    note: 'Configure the commands collection in AttributeResolver and register it with $commands->addFromAttributes(\'commands\').',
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
    summary: 'Map your fields to real PHP properties. Your editor sees the types and PHP checks the values.',
    note: 'With public protected(set), callers can read directly while writes go through the entity API. Inside entity methods, use set() or patch() to keep dirty tracking intact.',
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
    summary: 'Compute a value with a PHP getter. Reading $article->label still looks like any other property access.',
    note: 'Existing CakePHP accessors still work. Adopt native hooks one field at a time.',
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
    summary: 'Fluent methods return static and core constants declare their types. PHP can catch incompatible overrides earlier.',
    note: 'Review method signatures in your controllers and plugins. Controller callbacks such as beforeFilter() now require void.',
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
    summary: 'Discard the result of an immutable with*() call and PHP now warns you. Keep the returned object to apply the change.',
    note: 'CakePHP marks these methods with #[NoDiscard]. The 5.x example shows a silent mistake that leaves the original response unchanged.',
    docs: 'appendices/6-0-migration-guide.html#behavior-changes',
    previous: `// This ignores the new response.
$response->withHeader('X-Articles', 'yes');

return $response;`,
    current: `$response = $response->withHeader('X-Articles', 'yes');

return $response;`,
  },
];
